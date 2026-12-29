import assert from 'node:assert/strict';
import test from 'node:test';
import { Beat, RATE } from '../web/beat.js';

/** The same "random" numbers every time. */
function dice(seed = 7) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const sound = (sec, fn) => Float64Array.from({ length: Math.round(sec * RATE) }, (_, i) => fn(i / RATE, i));
/** Plays it in small pieces, as a computer does. Gives the last answer, and when the first one came. */
function hear(samples, beat = new Beat()) {
  let first = null;
  for (let i = 0; i < samples.length; i += 441) {
    beat.push(samples.subarray(i, i + 441));
    if (beat.music && first === null) first = (i + 441) / RATE;
  }
  return { music: beat.music, first, beat };
}

/** A bass drum on every beat, a hi-hat in between, and a held chord. */
function song(sec, bpm, volume = 1) {
  const random = dice();
  const every = 60 / bpm;
  return sound(sec, (t) => {
    const at = t % every;
    const hat = (t + every / 2) % every;
    return volume * (0.6 * Math.sin(2 * Math.PI * 60 * at) * Math.exp(-at * 18) + 0.1 * (random() - 0.5) * Math.exp(-hat * 60)
      + 0.05 * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 277 * t) + Math.sin(2 * Math.PI * 330 * t)));
  });
}

test('finds the speed of a song, and the moment of the beat', () => {
  for (const bpm of [84, 97.3, 120, 140]) {
    const long = 20;
    const { music, first } = hear(song(long, bpm));
    assert.ok(music?.clear, `${bpm}`);
    assert.ok(Math.abs(60 / music.every / bpm - 1) < 0.01, `${bpm}: found ${60 / music.every}`);
    const off = (music.at * bpm) / 60;
    assert.ok(Math.abs(off - Math.round(off)) * music.every < 0.06, `${bpm}: ${off}`);
    assert.ok(first < 7, `${bpm}: after ${first} s`);
  }
});

test('a quiet song counts as much as a loud one', () => {
  assert.ok(hear(song(12, 110, 0.02)).music?.clear);
});

test('held notes without a beat are music too', () => {
  const chords = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [196, 247, 330]];
  const { music } = hear(sound(16, (t) => {
    const bar = Math.floor(t / 2.7);
    const swell = Math.sin((Math.PI * (t % 2.7)) / 2.7) * 0.7 + 0.3;
    return 0.1 * swell * chords[bar % 4].reduce((sum, f) => sum + Math.sin(2 * Math.PI * f * t), 0);
  }));
  assert.ok(music);
});

test('something like speech does not make anybody dance', () => {
  const random = dice(11);
  const words = [];
  for (let t = 0; t < 30;) {
    const long = 0.08 + random() * 0.2;
    words.push({ t, long, pitch: 100 + random() * 60, glide: (random() - 0.5) * 120, hiss: random() < 0.35 });
    t += long + (random() < 0.2 ? 0.25 + random() * 0.5 : random() * 0.07);
  }
  let i = 0;
  const { first } = hear(sound(30, (t) => {
    while (words[i + 1]?.t <= t) i += 1;
    const { t: from, long, pitch, glide, hiss } = words[i];
    const at = t - from;
    if (at > long) return 0.001 * (random() - 0.5);
    const shape = Math.sin((Math.PI * at) / long);
    if (hiss) return 0.1 * shape * (random() - 0.5);
    let sum = 0;
    for (let n = 1; n < 9; n++) sum += Math.sin(2 * Math.PI * n * (pitch + glide * at) * at) / n;
    return 0.15 * shape * sum;
  }));
  assert.equal(first, null);
});

test('silence is no music, and it stops soon after a song', () => {
  assert.equal(hear(sound(10, () => 0)).first, null);
  const { music, beat } = hear(song(12, 120));
  assert.ok(music);
  assert.equal(hear(sound(2.5, () => 0), beat).music, null);
});
