// Finds the beat in the sound this computer plays, so your friend can dance to it. Plain maths, no browser and no recording:
// a few seconds of loudness changes are all it ever remembers.
export const RATE = 11025;       // samples a second, one channel
const SIZE = 256;                // samples in one look at the sound
const HOP = 128;                 // and from one look to the next
export const FPS = RATE / HOP;
const MEMORY = Math.round(7 * FPS);
const EVERY = Math.round(0.75 * FPS);      // how often the beat is looked for
const EDGES = [1, 3, 5, 8, 12, 18, 27, 40, 60, 90, 128];      // frequency bands, from the bass drum to the cymbals
const QUIET = 4e-4;              // less than this is silence
const [SHORT, LONG] = [0.3, 1.05].map((sec) => Math.round(sec * FPS));      // the time from beat to beat
const STEADY = 0.005;            // how fast the average follows, about 2 seconds
const HELD = 12;                 // looks: a note is still there 0.14 seconds later, a spoken sound has moved on
const [START, STOP] = [0.66, 0.42];        // how sure it must be. Tuned on 28 pieces of music and 32 recordings of talking and noise, also Hindi
const SWAY = 1.1;                // seconds from side to side when the music has no clear beat

const hann = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const [cos, sin] = [Math.cos, Math.sin].map((f) => Float64Array.from({ length: SIZE / 2 }, (_, i) => f((2 * Math.PI * i) / SIZE)));

/** How loud each frequency is, 43 Hz apart. */
function spectrum(frame) {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    let j = 0;
    for (let bit = 1, back = SIZE >> 1; bit < SIZE; bit <<= 1, back >>= 1) if (i & bit) j |= back;
    re[j] = frame[i] * hann[i];
  }
  for (let half = 1; half < SIZE; half *= 2) {
    const step = SIZE / 2 / half;
    for (let start = 0; start < SIZE; start += half * 2) {
      for (let k = 0; k < half; k++) {
        const [a, b] = [start + k, start + k + half];
        const [c, s] = [cos[k * step], -sin[k * step]];
        const [x, y] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c];
        re[b] = re[a] - x; im[b] = im[a] - y;
        re[a] += x; im[a] += y;
      }
    }
  }
  return Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.hypot(re[i], im[i]));
}

const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const bands = (full) => EDGES.slice(1).map((end, n) => mean(full.subarray(EDGES[n], end)));

/** Two spectra from 0, nothing in common, to 1, the same notes. */
function match(a, b) {
  const [p, q] = [mean(a), mean(b)];
  let [sum, x, y] = [0, 0, 0];
  for (let i = 0; i < a.length; i++) { sum += (a[i] - p) * (b[i] - q); x += (a[i] - p) ** 2; y += (b[i] - q) ** 2; }
  return x && y ? Math.max(0, sum / Math.sqrt(x * y)) : 0;
}

/** Only what is louder than the half second around it. */
function standOut(list) {
  const wide = Math.round(0.25 * FPS);
  const total = [0];
  for (const v of list) total.push(total.at(-1) + v);
  return list.map((v, i) => {
    const [a, b] = [Math.max(0, i - wide), Math.min(list.length, i + wide + 1)];
    return Math.max(0, v - (total[b] - total[a]) / (b - a));
  });
}

/** How alike the sound is to itself, lag looks later. 1 is a perfect repeat. */
function alike(x, lag) {
  const [low, share] = [Math.floor(lag), lag % 1];
  let [sum, a, b] = [0, 0, 0];
  for (let i = low + 1; i < x.length; i++) {
    const y = x[i - low] * (1 - share) + x[i - low - 1] * share;
    sum += x[i] * y; a += x[i] ** 2; b += y ** 2;
  }
  return a && b ? sum / Math.sqrt(a * b) : 0;
}

export class Beat {
  constructor() { this.reset(); }

  reset() {
    this.rest = [];
    this.looks = 0;              // since the start
    this.before = null;          // the look before this one: as an ear hears it, and as it was measured
    this.last = null;
    this.top = 0;
    this.jumps = [];             // how much louder it got, at each look
    this.thumps = [];            // the same, but mostly the low drums: they say when the beat is, the cymbals often play in between
    this.loud = [];
    this.usual = null;           // the average spectrum: a hum in a lecture hall never changes, notes do
    this.notes = [];             // the latest spectra without it, and how much each look still sounded like an earlier one
    this.held = [];
    this.period = 0;
    this.sure = null;            // how much this is music: see #judge
    this.music = null;           // null, or { every, at, clear }: seconds from beat to beat, when the last one was (in seconds of sound), and if there is a real beat
  }

  /** Takes samples from -1 to 1. */
  push(samples) {
    const all = this.rest.length ? Float64Array.from([...this.rest, ...samples]) : samples;
    let at = 0;
    for (; at + SIZE <= all.length; at += HOP) this.#look(all.subarray(at, at + SIZE));
    this.rest = Array.from(all.subarray(at));
  }

  #look(frame) {
    this.looks += 1;
    let power = 0;
    for (const v of frame) power += v * v;
    const loud = Math.sqrt(power / SIZE);
    const full = spectrum(frame);
    const now = bands(full);
    this.top = Math.max(this.top * 0.9985, ...now, 1e-3);        // so a quiet song counts as much as a loud one
    const level = now.map((v) => Math.log1p((60 * v) / this.top));
    let [jump, thump] = [0, 0];
    if (this.before) {
      level.forEach((v, i) => {
        jump += Math.max(0, v - this.before[i]) * (i < 2 ? 1.6 : 1);
        thump += Math.max(0, now[i] - this.last[i]) * (i < 2 ? 4 : i < 4 ? 1 : 0.25);
      });
    }
    this.before = level;
    this.last = now;
    this.jumps.push(jump);
    this.thumps.push(thump);
    this.loud.push(loud);
    const tones = full.subarray(2, 56);
    this.usual ??= Float64Array.from(tones);
    this.notes.push(tones.map((v, i) => v - this.usual[i]));
    const pace = Math.max(STEADY, 1 / this.looks);
    tones.forEach((v, i) => { this.usual[i] += (v - this.usual[i]) * pace; });
    this.held.push(match(this.notes.at(-1), this.notes[0]));
    if (this.notes.length > HELD) this.notes.shift();
    if (this.jumps.length > MEMORY) for (const list of [this.jumps, this.thumps, this.loud, this.held]) list.shift();
    if (this.looks % EVERY === 0) this.music = this.#judge();
  }

  /** Music has a beat, holds its notes and has few gaps. Speech has none of the three. */
  #judge() {
    const beat = this.#find();
    if (!beat) { this.sure = null; this.period = 0; return null; }
    const usual = mean(this.loud);
    const held = mean(this.held.filter((_, i) => this.loud[i] > usual * 0.3));
    const gaps = this.loud.filter((v) => v < usual * 0.35).length / this.loud.length;
    const score = 3 * beat.strength + held - gaps;
    this.sure = this.sure === null ? { score, times: 1, strength: beat.strength } : {
      score: this.sure.score + (score - this.sure.score) * 0.35, strength: this.sure.strength + (beat.strength - this.sure.strength) * 0.35, times: this.sure.times + 1,
    };
    if (this.sure.times < 3 || this.sure.score < (this.music ? STOP : START)) return null;
    return this.sure.strength > (this.music?.clear ? 0.09 : 0.13) ? { every: beat.every, at: beat.at, clear: true } : { every: SWAY, at: 0, clear: false };
  }

  get silent() { return this.loud.length < 20 || this.loud.slice(-Math.round(1.2 * FPS)).every((v) => v < QUIET); }

  #find() {
    if (this.silent || this.jumps.length < 3.5 * FPS) return null;
    const hits = standOut(this.jumps);
    const middle = mean(hits);
    const y = hits.map((v) => v - middle);

    const near = new Map();
    const same = (lag) => { const key = Math.round(lag); if (!near.has(key)) near.set(key, alike(y, key)); return near.get(key); };
    let best = { score: 0, lag: 0 };
    for (let lag = SHORT; lag <= LONG; lag++) {
      const bpm = (60 * FPS) / lag;
      const taste = Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.75) ** 2);          // people tap at about two beats a second
      const kept = this.period && Math.abs(lag / this.period - 1) < 0.05 ? 1.2 : 1;
      const score = (same(lag) + 0.6 * Math.max(same(2 * lag - 1), same(2 * lag), same(2 * lag + 1))) * taste * kept;
      if (score > best.score) best = { score, lag };
    }
    if (!best.lag) return { strength: 0 };

    // Four beats at once give the length of one beat four times as exactly.
    let fine = { v: -1, lag: best.lag };
    for (let lag = best.lag * 4 - 4; lag <= best.lag * 4 + 4; lag += 0.25) {
      if (lag > y.length * 0.7) break;
      const v = alike(y, lag);
      if (v > fine.v) fine = { v, lag: lag / 4 };
    }
    this.period = fine.lag;
    const strength = mean([alike(y, fine.lag), alike(y, 2 * fine.lag), Math.max(fine.v, 0)]);

    const x = standOut(this.thumps);
    let last = { v: -1, back: 0 };
    for (let back = 0; back < fine.lag; back += 0.5) {
      let v = 0;
      for (let i = x.length - 1 - back, w = 1; i >= 1; i -= fine.lag, w *= 0.93) {
        const [low, share] = [Math.floor(i), i % 1];
        v += w * (x[low] * (1 - share) + (x[low + 1] ?? 0) * share);
      }
      if (v > last.v) last = { v, back };
    }
    return { strength, every: fine.lag / FPS, at: ((this.looks - 1) * HOP + SIZE / 2) / RATE - last.back / FPS };
  }
}
