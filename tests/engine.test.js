import test from 'node:test';
import assert from 'node:assert/strict';
import { Block, suggestLength } from '../web/engine.js';

/** Runs [[seconds, state], ...] at four ticks a second and returns all events. */
function play(block, script) {
  const events = [];
  for (const [sec, state] of script) {
    for (let i = 0; i < sec * 4; i++) events.push(...block.tick(block.last + 250, state));
  }
  return events;
}
const make = (o = {}) => new Block({ plannedSec: 600, graceSec: 4, startedAt: 1_800_000_000_000, ...o });
const near = (a, b, d = 0.6) => assert.ok(Math.abs(a - b) <= d, `${a} is not close to ${b}`);
const types = (e) => e.map((x) => x.type);

test('steady work fills the clock and completes', () => {
  const b = make();
  const e = play(b, [[300, 'screen'], [310, 'book']]);
  assert.deepEqual(types(e), ['complete']);
  assert.equal(e[0].capped, false);
  near(b.focusedSec, 600);
  near(b.bestStreak, 600);
});

test('a short glance is forgiven', () => {
  const b = make();
  const e = play(b, [[60, 'book'], [3, 'away'], [60, 'book']]);
  assert.deepEqual(e, []);
  near(b.focusedSec, 123);
  assert.equal(b.distractions.length, 0);
  near(b.bestStreak, 123);
});

test('a real drift is counted from its first second', () => {
  const b = make();
  const e = play(b, [[60, 'screen'], [20, 'away'], [30, 'screen']]);
  assert.deepEqual(types(e), ['distracted', 'returned']);
  near(b.focusedSec, 90);
  near(b.awaySec, 20);
  assert.equal(b.distractions.length, 1);
  near(b.distractions[0].at, 60);
  near(b.distractions[0].sec, 20);
  near(b.bestStreak, 60);
});

test('a flicker of focus does not split one drift into two', () => {
  const b = make();
  play(b, [[60, 'screen'], [10, 'away'], [1, 'screen'], [10, 'away'], [20, 'screen']]);
  assert.equal(b.distractions.length, 1);
  near(b.distractions[0].sec, 21);
  near(b.focusedSec, 80);
});

test('one wrong look does not cancel the countdown', () => {
  const b = make();
  const flicker = Array.from({ length: 6 }, () => [[1.5, 'away'], [0.25, 'screen']]).flat();
  const e = play(b, [[60, 'screen'], ...flicker]);
  assert.deepEqual(types(e), ['distracted']);
  assert.equal(b.distractions[0].kind, 'away');
});

test('washroom is neither focus nor distraction', () => {
  const b = make();
  play(b, [[60, 'book'], [240, 'washroom'], [60, 'book']]);
  near(b.focusedSec, 120);
  near(b.awaySec, 0);
  near(b.score, 1);
  assert.equal(b.distractions.length, 0);
});

test('time while the laptop slept is not counted as study', () => {
  const b = make();
  play(b, [[60, 'screen']]);
  b.tick(b.last + 3600_000, 'screen');
  play(b, [[60, 'screen']]);
  near(b.focusedSec, 120);
  near(b.time.off, 3600);
  near(b.awaySec, 0);
});

test('a rough block ends by itself instead of dragging on', () => {
  const b = make();
  const e = play(b, Array.from({ length: 200 }, () => [[10, 'screen'], [20, 'away']]).flat());
  assert.equal(e.at(-1).type, 'complete');
  assert.equal(e.at(-1).capped, true);
  near(b.seatSec, 960, 1);
});

test('ending in the middle of anything loses no time', () => {
  for (const tail of [[[2, 'away']], [[10, 'away']], [[10, 'away'], [1, 'book']], [[5, 'washroom']]]) {
    const b = make();
    play(b, [[30, 'book'], ...tail]);
    b.end();
    const total = Object.values(b.time).reduce((x, y) => x + y, 0);
    near(total, b.elapsed, 0.01);
    near(b.segments.at(-1)[1], b.elapsed, 0.01);
    assert.ok(b.awaySec >= -0.01);
  }
});

test('next length follows how the last block went', () => {
  const last = (plannedSec, focusedSec, awaySec, capped = false) => ({ plannedSec, focusedSec, awaySec, capped });
  assert.equal(suggestLength(null), 25);
  assert.equal(suggestLength(last(1500, 1500, 60)), 30);
  assert.equal(suggestLength(last(1500, 1500, 500)), 25);
  assert.equal(suggestLength(last(1500, 900, 1500, true)), 20);
  assert.equal(suggestLength(last(600, 200, 700, true)), 10);
  assert.equal(suggestLength(last(3000, 3000, 0)), 50);
  assert.equal(suggestLength(last(3000, 3000, 0), true), 25);
  assert.equal(suggestLength(last(600, 200, 700, true), true), 10);
});
