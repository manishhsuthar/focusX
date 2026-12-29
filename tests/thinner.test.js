import test from 'node:test';
import assert from 'node:assert/strict';
import { thinner } from '../web/ears.js';
import { Beat, RATE } from '../web/beat.js';

const wave = (hz, rate, seconds) => Float32Array.from({ length: rate * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));

test('any sound card gives the same number of samples a second, in pieces of any size', () => {
  for (const rate of [44100, 48000, 96000, 192000]) {
    for (const piece of [128, 441, 480, 1000]) {
      const thin = thinner();
      const all = wave(220, rate, 2);
      let count = 0;
      for (let i = 0; i < all.length; i += piece) count += thin(all.subarray(i, i + piece), rate).length;
      assert.ok(Math.abs(count - 2 * RATE) <= 1, `${rate} in pieces of ${piece}: ${count}`);
    }
  }
});

test('a tone stays the same tone, and keeps its loudness', () => {
  const few = thinner()(wave(220, 48000, 1), 48000);
  const crossings = few.filter((v, i) => i && Math.sign(v) !== Math.sign(few[i - 1])).length;
  assert.ok(Math.abs(crossings - 440) <= 2, `${crossings}`);
  assert.ok(Math.abs(Math.max(...few) - 0.5) < 0.01);
});

test('silence, and the faint noise of a sound card, is no music', () => {
  for (const loud of [0, 1e-5, 3e-4]) {
    const beat = new Beat();
    for (let i = 0; i < 12 * RATE; i += 512) { beat.push(Float64Array.from({ length: 512 }, () => (Math.random() - 0.5) * 2 * loud)); assert.equal(beat.music, null); }
  }
});
