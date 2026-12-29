import test from 'node:test';
import assert from 'node:assert/strict';
import { gaps, thinner } from '../web/ears.js';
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

test('sound that the browser lost is noticed, a clock that trembles is not', () => {
  const missing = gaps();
  let at = 100;
  let sum = 0;
  for (let i = 0; i < 1000; i++) { sum += missing(at + (i % 3) * 0.004, 0.01); at += 0.01; }
  assert.equal(sum, 0);
  assert.ok(Math.abs(missing(at + 0.683, 0.01) - 0.683) < 0.01);
  assert.equal(missing(at + 0.693, 0.01), 0);
});

test('a page that was busy stays on the beat', () => {
  const song = (from, n) => Float64Array.from({ length: n }, (_, i) => {
    const t = (from + i) / RATE;
    return 0.55 * Math.sin(2 * Math.PI * 65 * (t % 0.5)) * Math.exp(-(t % 0.5) * 18) + 0.05 * Math.sin(2 * Math.PI * 330 * t);
  });
  const beat = new Beat();
  const missing = gaps();
  const piece = 110;
  for (let i = 0; i + piece <= 14 * RATE; i += piece) {
    const t = i / RATE;
    if (t > 7 && t < 7.68) continue;              // thrown away
    const lost = missing(t, piece / RATE);
    if (lost) beat.push(new Float64Array(Math.round(lost * RATE)));
    beat.push(song(i, piece));
  }
  const off = (beat.music.at / 0.5) % 1;
  assert.ok(Math.min(off, 1 - off) < 0.04, `${off} of a beat`);
});
