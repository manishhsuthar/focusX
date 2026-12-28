import test from 'node:test';
import assert from 'node:assert/strict';
import { HEIGHT, ShakeMeter, WIDTH } from '../web/shake.js';

let seed = 11;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// A room with shelves and shadows: smooth detail at a few sizes.
const waves = Array.from({ length: 14 }, () => [random() * 0.5, random() * 0.5, random() * 6.3, 8 + random() * 14]);
const room = (x, y) => 120 + waves.reduce((s, [a, b, c, high]) => s + Math.sin(a * x + b * y + c) * high, 0) / 1.6;

/** One camera picture. shift: how far the laptop moved. me: where you are. */
function picture({ shift = [0, 0], me = 32, light = 1, wall = false, noise = 3 } = {}) {
  const out = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const [u, v] = [x - shift[0], y - shift[1]];
    const you = ((u - me) / 11) ** 2 + ((v - 30) / 20) ** 2 < 1;
    const value = (you ? 90 + 40 * Math.sin(u * 0.9) * Math.cos(v * 0.7) : wall ? 150 : room(u, v)) * light + (random() - 0.5) * noise;
    out.set([value, value, value, 255], (y * WIDTH + x) * 4);
  }
  return out;
}
/** Plays pictures made by scene(t) at 15 a second and returns the reported shakes. */
function watch(scene, sec) {
  const meter = new ShakeMeter();
  const found = [];
  for (let t = 0; t < sec; t += 1 / 15) { const shake = meter.look(picture(scene(t)), t); if (shake) found.push({ t, ...shake }); }
  return found;
}

test('a shaking laptop is noticed within a second', () => {
  const found = watch((t) => ({ shift: t > 1 && t < 2 ? [Math.sin(t * 25) * 3, Math.cos(t * 21)] : [0, 0] }), 4);
  assert.equal(found.length, 1);
  assert.ok(found[0].t < 2 && found[0].power >= 0.3 && found[0].power <= 1);
});

test('a harder shake has more power', () => {
  const [soft, hard] = [2, 4].map((size) => watch((t) => ({ shift: t > 1 ? [Math.sin(t * 16) * size, 0] : [0, 0] }), 3)[0]?.power);
  assert.ok(soft && hard && hard > soft, `${soft} ${hard}`);
});

test('nothing you do in front of a still laptop counts as a shake', () => {
  assert.deepEqual(watch((t) => ({ me: 32 + Math.sin(t * 9) * 9 }), 8), [], 'rocking in the chair');
  assert.deepEqual(watch((t) => ({ me: t % 4 < 2 ? 32 : 200 }), 8), [], 'leaving and coming back');
  assert.deepEqual(watch((t) => ({ light: 1 + Math.sin(t * 8) * 0.25 }), 8), [], 'light that flickers');
  for (const speed of [17, 40, 61]) assert.deepEqual(watch((t) => ({ shift: [Math.sin(t * speed) * 0.45, Math.cos(t * speed * 0.9) * 0.45] }), 20), [], 'typing on the laptop');
  assert.deepEqual(watch((t) => ({ shift: [Math.max(0, Math.min(8, (t - 1) * 20)), 0] }), 4), [], 'turning the laptop once');
  assert.deepEqual(watch(() => ({ noise: 26 }), 8), [], 'a noisy picture in the dark');
});

test('an empty wall shows nothing, so nothing is claimed', () => {
  assert.deepEqual(watch((t) => ({ wall: true, shift: [Math.sin(t * 25) * 3, 0] }), 3), []);
});
