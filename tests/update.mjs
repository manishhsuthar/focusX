// What people do who already have focusX: use the old version, install the new one over it, and turn on the computer.
// Usage: node tests/update.mjs old|new|again|gone <path to the app>. It uses the real places of this computer, so it only runs on GitHub or with a HOME of its own.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep, start, until } from './drive.mjs';

const [step, exe] = process.argv.slice(2);
const PORT = 4798;               // never the port of a focusX that somebody is really using
const launch = (file) => start(file, { port: PORT, env: { FOCUSX_PORT: PORT } });
assert.ok(process.env.CI || process.env.FOCUSX_TEST_HOME === os.homedir(), 'This test would change your own study log.');
const windows = process.platform === 'win32';
const config = windows ? process.env.APPDATA : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
const log = () => JSON.parse(readFileSync(path.join(config, 'focusX', 'data', 'focusx.json'), 'utf8'));

/** The command this computer runs when you log in, or null. */
function atLogin() {
  if (!windows) {
    const file = path.join(config, 'autostart', 'focusx.desktop');
    return existsSync(file) ? readFileSync(file, 'utf8').match(/^Exec=env "(.*)"$/m)[1] : null;
  }
  try {
    const text = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'focusX'], { encoding: 'utf8', stdio: 'pipe' });
    return text.match(/REG_SZ\s+(.*?)\s*$/m)[1].replaceAll('"', '');
  } catch { return null; }
}
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

const steps = {
  async old() {
    const app = await launch(exe);
    await until('the welcome page', () => app.shows('Who will study with you?'));
    await app.press('Cat');
    await until('the cat is here', () => app.friend.run(`document.title === 'Miso'`));
    await app.press('Let’s go');
    await until('the plan', () => app.shows('What are you studying now?'));
    await app.friend.run(`(() => { const form = document.querySelector('#panel form'); form.elements.name.value = 'Physics'; form.requestSubmit(); })()`);
    await until('the first subject', () => app.shows('Physics'));
    await app.quit();
    assert.deepEqual([log().settings.friend.name, log().subjects.length], ['Miso', 1]);
  },
  async new() {
    const app = await launch(exe);
    await until('the same cat after the update', () => app.friend.run(`document.title === 'Miso' && document.querySelector('.owl svg').dataset.kind === 'cat'`));
    assert.equal(atLogin(), null, 'nobody was asked yet');
    await app.open();
    await until('the subject is still there', () => app.shows('Physics'));
    await until('the question', () => app.shows('Shall I appear by myself when you turn on the computer?'));
    await app.press('Yes, please');
    const command = await until('the computer will start it', atLogin);
    assert.ok(same(command, exe), command);
    await until('the question goes away', async () => !await app.shows('Shall I appear by myself'));
    await app.quit();
    await login();
  },
  async again() {          // installed over itself, as every later update does
    assert.ok(same(atLogin(), exe), 'an update keeps it on the list');
    await login();
  },
  async gone() {
    if (windows) await until('no longer on the list', () => !atLogin());
    await until('the app is gone', () => !existsSync(exe));
    assert.equal(log().subjects.length, 1, 'the study log stays');
  },
};

/** Runs the command that the computer would run. */
async function login() {
  const app = await launch(atLogin());
  await until('the same cat at login', () => app.friend.run(`document.title === 'Miso' && document.visibilityState === 'visible'`));
  assert.equal(await app.full.run('desktop.startup()'), true);
  await app.quit();
}

try {
  await steps[step]();
  console.log(`All good: ${step}`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await sleep(500);
  process.exit();
}
