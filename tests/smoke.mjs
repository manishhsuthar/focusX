// Starts the finished app like a new user would and checks that it works. Usage: node tests/smoke.mjs <path to the app> [folder for pictures]
// GitHub runs this on Windows and Linux before a version can be released.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [exe, pictures] = process.argv.slice(2);
const home = mkdtempSync(path.join(os.tmpdir(), 'focusx-smoke-'));
const PORT = 4799;
const DEBUG = 9339;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
if (pictures) mkdirSync(pictures, { recursive: true });

const app = spawn(path.resolve(exe), [
  `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${path.join(home, 'profile')}`, '--use-fake-device-for-media-stream', '--mute-audio',
  ...(process.platform === 'linux' ? ['--no-sandbox', '--ozone-platform=x11'] : []),
], { env: { ...process.env, FOCUSX_PORT: PORT, FOCUSX_DATA: path.join(home, 'data') }, stdio: 'inherit' });
const ended = new Promise((done) => app.once('exit', done));

async function until(what, test, ms = 20_000) {
  const from = Date.now();
  const end = from + ms;
  let last;
  while (Date.now() < end) {
    try { last = await test(); if (last) { console.log(`ok  ${what} (${((Date.now() - from) / 1000).toFixed(1)} s)`); return last; } } catch (err) { last = err.message; }
    await sleep(150);
  }
  throw new Error(`Waited too long: ${what} (last: ${JSON.stringify(last)})`);
}

/** One window of the app, spoken to through the debugging port. */
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  const call = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
  await call('Runtime.enable');
  return {
    errors, call,
    async run(code) {
      const { result } = await call('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    },
    async picture(name) {
      if (pictures) writeFileSync(path.join(pictures, `${name}.png`), Buffer.from((await call('Page.captureScreenshot')).result.data, 'base64'));
    },
  };
}

try {
  const pages = await until('the app starts', async () => {
    const list = await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json();
    const find = (end) => list.find((p) => p.url === `http://127.0.0.1:${PORT}/${end}`)?.webSocketDebuggerUrl;
    const all = [find(''), find('widget.html'), find('sky.html')];
    return all.every(Boolean) && all;
  }, 45_000);
  const [full, friend, sky] = await Promise.all(pages.map(connect));
  const shows = (text) => friend.run(`!document.getElementById('panel').hidden && document.getElementById('panel').innerText.includes(${JSON.stringify(text)})`);
  const press = (text) => friend.run(`[...document.querySelectorAll('#panel button')].find((b) => b.offsetParent && b.innerText.includes(${JSON.stringify(text)})).click()`);
  const open = async () => { if (await friend.run(`document.getElementById('panel').hidden`)) await friend.run(`document.querySelector('.owl').click()`); };

  await until('a new user is asked who studies with them', () => shows('Who will study with you?'));
  await press('Cat');
  await until('the cat is here', () => friend.run(`document.title === 'Miso'`));
  await friend.picture('1-welcome');
  await press('Let’s go');
  await until('the plan', () => shows('What are you studying now?'));
  await friend.run(`(() => { const form = document.querySelector('#panel form'); form.elements.name.value = 'Physics'; form.requestSubmit(); })()`);
  await until('the first subject', () => shows('Physics'));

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
  assert.deepEqual([...full.errors, ...friend.errors, ...sky.errors], []);

  friend.run(`desktop.command('quit')`).catch(() => {});
  assert.equal(await Promise.race([ended.then(() => 'ended'), sleep(10_000)]), 'ended', 'the app closes');
  console.log('ok  the app closes\nAll good.');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
  app.kill();
} finally {
  await Promise.race([ended, sleep(5000)]);
  await sleep(500);
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  process.exit();
}
