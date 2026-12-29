import assert from 'node:assert/strict';
import test from 'node:test';
import { Metronome, moveAt, dancer } from '../web/dance.js';

test('counts beats from the first answer on', () => {
  const clock = new Metronome();
  clock.hear({ every: 500, at: 10_000 }, 10_250);
  assert.ok(Math.abs(clock.count(10_250) - 0.5) < 1e-9);
  assert.ok(Math.abs(clock.count(11_500) - 3) < 1e-9);
});

test('a small mistake goes away without a jump', () => {
  const clock = new Metronome();
  clock.hear({ every: 500, at: 0 }, 0);
  let now = 0;
  for (let i = 0; i < 12; i++) {
    now += 750;
    const before = clock.count(now);
    clock.hear({ every: 520, at: 100 }, now);
    assert.ok(Math.abs(clock.count(now) - before) < 1e-9, 'no jump');
    assert.ok(clock.count(now + 100) > before, 'never backwards');
  }
  const off = clock.count(now) - (now - 100) / 520;
  assert.ok(Math.abs(off - Math.round(off)) < 0.03, `${off}`);
});

test('another song, twice as slow, is still in time', () => {
  const clock = new Metronome();
  clock.hear({ every: 400, at: 0 }, 0);
  for (let now = 750; now < 12_000; now += 750) clock.hear({ every: 800, at: 350 }, now);
  const off = clock.count(12_000) - (12_000 - 350) / 800;
  assert.ok(Math.abs(off - Math.round(off)) < 0.04, `${off}`);
});

test('four moves, eight beats each', () => {
  assert.deepEqual([0, 7.9, 8, 16, 24, 32].map(moveAt), [0, 0, 1, 2, 3, 0]);
});

test('music that stops between two pictures does no harm', (t) => {
  const waiting = [];
  globalThis.requestAnimationFrame = (step) => waiting.push(step);
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const follow = dancer({ dataset: {}, getAnimations: () => [] });
  follow({ every: 500, at: Date.now(), clear: true });
  follow(null);
  waiting.forEach((step) => step());
});
