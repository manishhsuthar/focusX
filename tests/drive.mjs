// Starts the finished app and talks to its windows through the debugging port. Used by smoke.mjs and update.mjs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DEBUG = 9339;
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function until(what, test, ms = 20_000) {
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
async function connect(url, pictures) {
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

/** Starts the app and waits for its three windows. env says where the study log is and which port to use. The pretended camera also beeps
 *  instead of the sound of the computer on Windows, so the music test goes without it. */
export async function start(exe, { env = {}, args = [], port = 4747, pictures, camera = true } = {}) {
  if (pictures) mkdirSync(pictures, { recursive: true });
  const app = spawn(path.resolve(exe), [
    `--remote-debugging-port=${DEBUG}`, '--mute-audio', ...(camera ? ['--use-fake-device-for-media-stream'] : []), ...args,
    ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : []),
  ], { env: { ...process.env, ...env }, stdio: 'inherit' });
  const ended = new Promise((done) => app.once('exit', done));
  const stop = async () => { app.kill(); await Promise.race([ended, sleep(5000)]); };
  try {
    const pages = await until('the app starts', async () => {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json();
      const find = (end) => list.find((p) => p.url === `http://127.0.0.1:${port}/${end}`)?.webSocketDebuggerUrl;
      const all = [find(''), find('widget.html'), find('sky.html')];
      return all.every(Boolean) && all;
    }, 45_000);
    const [full, friend, sky] = await Promise.all(pages.map((url) => connect(url, pictures)));
    return {
      full, friend, sky, stop,
      shows: (text) => friend.run(`!document.getElementById('panel').hidden && document.getElementById('panel').innerText.includes(${JSON.stringify(text)})`),
      press: (text) => friend.run(`[...document.querySelectorAll('#panel button')].find((b) => b.offsetParent && b.innerText.includes(${JSON.stringify(text)})).click()`),
      open: async () => { if (await friend.run(`document.getElementById('panel').hidden`)) await friend.run(`document.querySelector('.owl').click()`); },
      async quit() {
        assert.deepEqual([...full.errors, ...friend.errors, ...sky.errors], []);
        friend.run(`desktop.command('quit')`).catch(() => {});
        assert.equal(await Promise.race([ended.then(() => 'ended'), sleep(10_000)]), 'ended', 'the app closes');
        console.log('ok  the app closes');
      },
    };
  } catch (err) { await stop(); throw err; }
}
