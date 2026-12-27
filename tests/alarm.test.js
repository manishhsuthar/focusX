import test from 'node:test';
import assert from 'node:assert/strict';

const notes = [];
let stopped = 0;
globalThis.AudioContext = class {
  currentTime = 0;
  resume() {}
  createGain() { const g = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime: (v) => notes.push(v) }; return { gain: g, connect: () => ({}) }; }
  createOscillator() { let begun = false; return { frequency: {}, connect: (x) => ({ connect() {}, ...x }), start() { begun = true; }, stop(at) { if (begun && at === undefined) stopped += 1; } }; }
};
const { Alarm } = await import('../web/alarm.js');
const run = (alarm, from, to, active = true) => { notes.length = 0; for (let t = from; t < to; t += 250) alarm.update(t, active); return notes.length; };

test('repeats every second, gets louder, and stops at once', () => {
  const alarm = new Alarm(() => 'loud');
  assert.equal(run(alarm, 0, 3000), 12);
  const first = notes[0];
  run(alarm, 3000, 12000);
  assert.ok(notes.at(-1) > first);
  alarm.update(12000, false);
  assert.equal(alarm.on, false);
  assert.ok(stopped > 0);
  assert.equal(run(alarm, 12250, 20000, false), 0);
});

test('calms down after a minute and respects Off', () => {
  const alarm = new Alarm(() => 'loud');
  run(alarm, 0, 61000);
  assert.ok(run(alarm, 61000, 121000) <= 5 * 4);
  assert.equal(run(new Alarm(() => 'off'), 0, 5000), 0);
});
