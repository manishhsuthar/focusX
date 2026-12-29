// Keeps the dance in hoot.css in time with the music. The styles are drawn for two beats a second, this file makes them faster or slower.
export const DRAWN = 500;        // milliseconds for one beat in hoot.css
const MOVES = 4;                 // sway, arms up, turn, jump
const LONG = 8;                  // beats until the next move

/** Counts beats. A new answer from the music never makes it jump: it hurries or waits a little until it is right again. */
export class Metronome {
  constructor() { this.stop(); }

  stop() { Object.assign(this, { beats: 0, time: 0, every: 0, rate: 0 }); }

  /** How many beats have passed, with the part of the current one. */
  count(now) { return this.beats + (now - this.time) * this.rate; }

  hear({ every, at }, now) {
    const want = (now - at) / every;
    if (!this.every) this.beats = ((want % 1) + 1) % 1; else this.beats = this.count(now);
    const off = want - this.beats - Math.round(want - this.beats);          // -0.5 to 0.5 of a beat
    this.time = now;
    this.every = every;
    this.rate = (1 + Math.max(-0.15, Math.min(0.15, off * 0.4))) / every;
  }
}

export const moveAt = (beats) => Math.floor(beats / LONG) % MOVES;

/** Makes the friend inside el dance. Call follow() with every new state. */
export function dancer(el) {
  const clock = new Metronome();
  let timer = 0;
  let last = null;

  function step() {
    if (!last) return;                     // the music stopped a moment ago
    const beats = clock.count(Date.now());
    el.dataset.move = last.clear ? moveAt(beats) : 0;
    for (const move of el.getAnimations({ subtree: true })) {
      if (!move.animationName?.startsWith('dance')) continue;
      move.playbackRate = clock.rate * DRAWN;
      move.currentTime = beats * DRAWN;
    }
  }

  return function follow(music) {
    if (!music) {
      clearInterval(timer);
      timer = 0;
      last = null;
      clock.stop();
      return;
    }
    if (music.at !== last?.at || music.every !== last.every) { last = music; clock.hear(music, Date.now()); }
    if (!timer) timer = setInterval(step, 250);
    requestAnimationFrame(step);           // the styles of this state are there one frame later
  };
}
