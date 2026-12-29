// Starts the finished app like a new user would and checks that it works. Usage: node tests/smoke.mjs <path to the app> [folder for pictures]
// GitHub runs this on Windows and Linux before a version can be released.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep, start, until } from './drive.mjs';

const [exe, pictures] = process.argv.slice(2);
const home = mkdtempSync(path.join(os.tmpdir(), 'focusx-smoke-'));
const PORT = 4799;
let app;

try {
  app = await start(exe, { port: PORT, pictures, args: [`--user-data-dir=${path.join(home, 'profile')}`], env: { FOCUSX_PORT: PORT, FOCUSX_DATA: path.join(home, 'data'), XDG_CONFIG_HOME: path.join(home, 'config') } });
  const { full, friend, sky, shows, press, open } = app;

  await until('a new user is asked who studies with them', () => shows('Who will study with you?'));
  await press('Cat');
  await until('the cat is here', () => friend.run(`document.title === 'Miso'`));
  await friend.picture('1-welcome');
  await friend.run(`document.querySelector('#panel .tick input').click()`);        // this test must not change what your computer starts
  await press('Let’s go');
  await until('the plan', () => shows('What are you studying now?'));
  await friend.run(`(() => { const form = document.querySelector('#panel form'); form.elements.name.value = 'Physics'; form.requestSubmit(); })()`);
  await until('the first subject', () => shows('Physics'));
  assert.equal(await full.run('desktop.startup()'), false, 'it does not start by itself when you said no');

  await press('Play with Miso');
  await until('camera and face tracking work', async () => { await open(); return shows('Let Miso sleep'); }, 60_000);
  await friend.picture('2-camera');
  await press('Let Miso sleep');

  await open();
  await press('Without camera');
  const clock = () => friend.run(`document.querySelector('.pill span').textContent`);
  const first = await until('a block runs', async () => /^\d+:\d\d$/.test(await clock()) && await clock());
  await until('the clock moves', async () => await clock() !== first);

  await until('the thing recogniser answers', async () => {
    const answer = await full.run(`new Promise((done) => {
      const worker = new Worker('/held-worker.js', { type: 'module' });
      worker.onmessage = ({ data }) => { worker.terminate(); done(data); };
      worker.onerror = (e) => done({ type: 'failed', message: e.message });
      const { buffer } = new Uint8ClampedArray(384 * 384 * 4).fill(128);
      worker.postMessage({ pixels: buffer }, [buffer]);
    })`);
    assert.equal(answer.type, 'held', answer.message);
    return answer.sure > 0;
  }, 40_000);

  const place = () => friend.run('[screenX, screenY, innerWidth, innerHeight, screen.availLeft, screen.availTop, screen.availWidth, screen.availHeight]');
  const before = await place();
  const [x, y] = await friend.run(`(() => { const r = document.querySelector('.owl').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const mouse = (type, dx) => friend.call('Input.dispatchMouseEvent', { type, x: x - dx, y: y - dx * 0.6, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', 0);
  for (let i = 1; i <= 12; i++) { await mouse('mouseMoved', i * 20); await sleep(16); }
  await until('he hangs in the air', () => friend.run(`document.body.classList.contains('away')`));
  assert.equal(await sky.run(`document.querySelector('.hoot svg').dataset.kind`), 'cat');
  for (let i = 13; i <= 20; i++) { await mouse('mouseMoved', i * 20); await sleep(16); }
  await mouse('mouseReleased', 400);
  await until('he lands', () => friend.run(`!document.body.classList.contains('away')`));
  await sleep(600);
  const after = await place();
  console.log('   from', before.join(' '), 'to', after.join(' '));
  const [left, top, width, height, areaX, areaY, areaW, areaH] = after;
  assert.ok(left < before[0] - 50, 'he landed somewhere else');
  assert.ok(left >= areaX - 1 && top >= areaY - 1 && left + width <= areaX + areaW + 1 && top + height <= areaY + areaH + 1, 'he landed on the screen');
  await friend.picture('3-landed');

  const saved = await until('everything is saved', () => { const log = JSON.parse(readFileSync(path.join(home, 'data', 'focusx.json'), 'utf8')); return log.settings.met && log.draft && log; }, 40_000);
  assert.deepEqual(saved.settings.friend, { kind: 'cat', name: 'Miso', size: 'normal' });
  await app.quit();
  console.log('All good.');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
  await app?.stop();
} finally {
  await sleep(500);
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  process.exit();
}
