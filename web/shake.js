// Notices when the laptop itself shakes. Few laptops have a motion sensor, but all have a camera: when the laptop moves,
// the whole room jumps in the picture. When only you move, the room behind you stays still.
export const WIDTH = 64;
export const HEIGHT = 48;

const TILE = 16;                 // the picture is cut into 4 x 3 tiles
const REACH = 6;                 // how far a tile may have moved between two pictures
const SMALL = 2;                 // moves below this come from typing or a wobbly table, not from a shake
const TEXTURE = 3;               // an empty wall cannot show movement, so tiles need some detail
const WINDOW = 1.2;              // seconds
const PAUSE = 2.5;               // seconds before the next shake can be reported
// You sit in the middle, so only the tiles around you count.
const ROOM = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [3, 1], [0, 2], [3, 2]];

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** How far one tile moved: [dx, dy], or null when it cannot tell. */
function tileMove(now, before, col, row) {
  const [x0, y0] = [Math.max(REACH, col * TILE), Math.max(REACH, row * TILE)];
  const [x1, y1] = [Math.min(WIDTH - REACH, (col + 1) * TILE), Math.min(HEIGHT - REACH, (row + 1) * TILE)];
  const size = (x1 - x0) * (y1 - y0);
  let texture = 0;
  let light = 0;                 // the camera also changes its brightness; that is not movement
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * WIDTH + x;
      texture += Math.abs(now[i] - now[i + 1]) + Math.abs(now[i] - now[i + WIDTH]);
      light += now[i] - before[i];
    }
  }
  if (texture / size < TEXTURE) return null;
  light /= size;
  const difference = (dx, dy) => {
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += Math.abs(now[y * WIDTH + x] - before[(y - dy) * WIDTH + x - dx] - light);
    return sum / size;
  };
  const still = difference(0, 0);
  let best = { dx: 0, dy: 0, error: still };
  for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) {
    const error = difference(dx, dy);
    if (error < best.error) best = { dx, dy, error };
  }
  if (!best.dx && !best.dy) return [0, 0];
  return best.error < still * 0.7 ? [best.dx, best.dy] : null;
}

export class ShakeMeter {
  constructor() { this.reset(); }

  reset() { this.before = null; this.jumps = []; this.quietUntil = -Infinity; }

  /** pixels: RGBA, 64 x 48. t: seconds. Returns { power, dir } once for each shake, otherwise null. */
  look(pixels, t) {
    const now = new Float32Array(WIDTH * HEIGHT);
    for (let i = 0; i < now.length; i++) now[i] = 0.3 * pixels[i * 4] + 0.59 * pixels[i * 4 + 1] + 0.11 * pixels[i * 4 + 2];
    const { before } = this;
    this.before = now;
    if (!before) return null;
    const moves = ROOM.map(([col, row]) => tileMove(now, before, col, row)).filter(Boolean);
    if (moves.length < 3) return null;
    const [dx, dy] = [0, 1].map((k) => middle(moves.map((m) => m[k])));
    const together = moves.filter((m) => Math.abs(m[0] - dx) <= 1 && Math.abs(m[1] - dy) <= 1).length;
    this.jumps = this.jumps.filter((j) => t - j.t < WINDOW);
    if ((dx || dy) && together >= moves.length * 0.7) this.jumps.push({ t, dx, dy });
    if (t < this.quietUntil) return null;

    // Moving the laptop once goes one way. Shaking it goes there and back.
    const along = ['dx', 'dy'].map((k) => {
      const steps = this.jumps.map((j) => j[k]).filter((v) => Math.abs(v) >= SMALL);
      return { sum: steps.reduce((s, v) => s + Math.abs(v), 0), turns: steps.filter((v, i) => i && Math.sign(v) !== Math.sign(steps[i - 1])).length };
    });
    const { sum, turns } = along[0].sum >= along[1].sum ? along[0] : along[1];
    if (!((turns >= 2 && sum >= 5) || (turns >= 1 && sum >= 7))) return null;
    const dir = Math.sign(dx) || 1;
    this.jumps = [];
    this.quietUntil = t + PAUSE;
    return { power: Math.min(1, 0.3 + sum / 24), dir };
  }
}
