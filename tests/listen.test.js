import test from 'node:test';
import assert from 'node:assert/strict';
import { Ears } from '../web/ears.js';

const turn = () => new Promise((done) => setImmediate(done));

/** A pretended Windows: gives its sound a moment after it was asked, and counts how often that was. */
function windows(t) {
  const open = [];
  let asked = 0;
  globalThis.window = {};
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { async getDisplayMedia() {
    asked += 1;
    await turn();
    let end;
    const ended = new Promise((done) => { end = done; });
    const track = { ended, readyState: 'live', stop() { track.readyState = 'ended'; end({ done: true }); } };
    open.push(track);
    return { getVideoTracks: () => [], getAudioTracks: () => [track] };
  } } });
  globalThis.MediaStreamTrackProcessor = function Processor({ track }) { return { readable: { getReader: () => ({ read: () => track.ended }) } }; };
  t.after(() => { delete globalThis.window; delete globalThis.navigator.mediaDevices; delete globalThis.MediaStreamTrackProcessor; });
  const ears = new Ears({ onSound() {}, async hear(on) { if (on) window.focusXListen(); return true; } }, () => {});
  return { ears, live: () => open.filter((one) => one.readyState === 'live').length, asked: () => asked };
}

test('Windows: asked several times at once, it listens only once', async (t) => {
  const { ears, live, asked } = windows(t);
  await Promise.all([ears.hear(true), ears.hear(true), ears.hear(true)]);
  for (let i = 0; i < 5; i++) await turn();
  await ears.hear(true);
  await turn();
  assert.deepEqual([asked(), live()], [1, 1]);
  await ears.hear(false);
  assert.equal(live(), 0);
});

test('Windows: turned off before the sound is there, it does not listen', async (t) => {
  const { ears, live } = windows(t);
  await ears.hear(true);
  await ears.hear(false);
  for (let i = 0; i < 5; i++) await turn();
  assert.equal(live(), 0);
});

test('Windows: off and on again listens again soon', async (t) => {
  const { ears, live } = windows(t);
  await ears.hear(true);
  for (let i = 0; i < 5; i++) await turn();
  await ears.hear(false);
  await ears.hear(true);
  await new Promise((done) => setTimeout(done, 700));
  assert.equal(live(), 1);
  await ears.hear(false);
});
