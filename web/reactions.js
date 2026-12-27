// Decides when Hoot should answer something you did. Pure logic, so it can be tested without a camera.

const SIGNS = {
  Thumb_Up: 'thumbs', Thumb_Down: 'comfort', Victory: 'victory', Open_Palm: 'wave', ILoveYou: 'love', Pointing_Up: 'point', Closed_Fist: 'bump',
};
const WHILE_STUDYING = new Set(['thumbs', 'comfort', 'victory', 'wave', 'love', 'smile', 'yawn', 'wink']);   // a writing hand can look like a fist or a point
const NEEDED = { smile: 3, yawn: 6, surprise: 2, wink: 1 };   // looks in a row, four a second; hand signs are checked twice a second
const SIGN_NEEDED = 2;
const PAUSE = 3;               // seconds between any two reactions
const SAME_AGAIN = 8;          // seconds before the same one again
const PLAYFUL = 5;             // this many in a minute of study time means you are playing, not studying
const TIMEOUT = 180;

export class Reactions {
  constructor() {
    this.run = {};             // how many looks in a row each thing has been seen
    this.shown = {};           // when each was last answered
    this.last = -Infinity;
    this.recent = [];
    this.quietUntil = -Infinity;
    this.restingSmile = 0.2;
  }

  /** look: { t (sec), smile, jaw, brow, wink, sign, front }. sign is undefined when hands were not checked. */
  read(look, studying) {
    const { t } = look;
    const seen = {
      smile: look.smile > Math.max(0.5, this.restingSmile + 0.3),
      yawn: look.jaw > 0.55,
      surprise: look.jaw > 0.25 && look.brow > 0.5,
      wink: look.front && look.wink > 0.45 && look.smile < 0.9,
    };
    // Learn your resting face slowly, and only from faces that are not a clear smile.
    if (look.smile !== undefined && look.smile < 0.75) this.restingSmile += (look.smile - this.restingSmile) * 0.01;

    let found = null;
    if (look.sign !== undefined) {
      const name = SIGNS[look.sign] ?? null;
      this.signRun = name && name === this.sign ? this.signRun + 1 : 1;
      this.sign = name;
      if (name && this.signRun === SIGN_NEEDED) found = name;
    }
    for (const [name, on] of Object.entries(seen)) {
      this.run[name] = on ? (this.run[name] || 0) + 1 : 0;
      if (this.run[name] === NEEDED[name]) found ??= name;
    }
    if (!found || (studying && !WHILE_STUDYING.has(found))) return null;
    if (t < this.quietUntil || t - this.last < PAUSE || t - (this.shown[found] ?? -Infinity) < SAME_AGAIN) return null;

    this.last = this.shown[found] = t;
    if (studying) {
      this.recent = [...this.recent.filter((x) => t - x < 60), t];
      if (this.recent.length >= PLAYFUL) {
        this.recent = [];
        this.quietUntil = t + TIMEOUT;
        return 'enough';
      }
    }
    return found;
  }
}
