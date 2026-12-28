import test from 'node:test';
import assert from 'node:assert/strict';
import { Flyer, upright } from '../web/physics.js';

const area = { left: 0, right: 1366, top: 29, floor: 740 };
const room = { left: 80, right: 1286, top: 120, bottom: 713 };
const inside = (f) => f.x > -40 && f.x < 1406 && f.y > -20 && f.y < 760;

function run(f, sec, dt = 1 / 60, each = () => {}) {
  let t = 0;
  while (t < sec && f.step(dt)) { t += dt; each(f, t); }
  return t;
}
/** Holds him by a point relative to his centre of mass and moves the hand along path(t). */
function carry(f, grip, path, sec) {
  f.grab(f.x + grip[0], f.y + grip[1]);
  const from = [...f.hand];
  for (let t = 0; t < sec; t += 1 / 60) { const [dx, dy] = path(t); f.move(from[0] + dx, from[1] + dy); f.step(1 / 60); }
}

test('held by the head he hangs straight down, held by the feet he hangs upside down', () => {
  const head = new Flyer({ x: 600, y: 300 });
  carry(head, [18, -40], () => [0, 0], 5);
  assert.ok(Math.abs(head.x - 618) < 1 && head.y > 300, 'his weight ends up under your hand');
  const feet = new Flyer({ x: 600, y: 300 });
  carry(feet, [2, 22], () => [0, 0], 6);
  assert.ok(Math.abs(upright(feet.angle)) > 2.9);
});

test('he swings when you pull him sideways and calms down again', () => {
  const f = new Flyer({ x: 300, y: 300 });
  let most = 0;
  f.grab(300, 255);
  for (let i = 0; i < 20; i++) { f.move(300 + i * 25, 255); f.step(1 / 60); most = Math.max(most, Math.abs(f.angle)); }
  assert.ok(most > 0.25 && most < 2, `swing ${most}`);
  for (let i = 0; i < 180; i++) f.step(1 / 60);
  assert.ok(Math.abs(f.angle) < 0.02);
});

test('put down slowly he stays where you leave him', () => {
  const f = new Flyer({ x: 400, y: 300 });
  carry(f, [0, -40], (t) => [Math.min(t, 1) * 200, 0], 2);
  assert.equal(f.drop({ area, room }), 'settle');
  assert.ok(run(f, 5) < 1.5);
  assert.ok(Math.hypot(f.x - 600, f.y - 300) < 2 && f.angle === 0 && f.mode === 'rest', `${f.x} ${f.y}`);
  const swinging = new Flyer({ x: 400, y: 300 });
  carry(swinging, [5, -40], (t) => [Math.min(t * 6, 1) * 200, 0], 0.3);          // let go in the middle of a swing
  swinging.drop({ area, room, calm: true });
  run(swinging, 5);
  assert.ok(Math.hypot(swinging.x - 600, swinging.y - 300) < 2, `${swinging.x} ${swinging.y}`);
});

test('thrown he bounces, stays on the screen and always ends upright on the floor', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let n = 0; n < 300; n++) {
    const f = new Flyer({ x: 100 + random() * 1100, y: 150 + random() * 500 });
    const [vx, vy] = [(random() - 0.5) * 7000, (random() - 0.6) * 6000];
    carry(f, [(random() - 0.5) * 60, (random() - 0.7) * 60], (t) => [vx * t, vy * t], 0.1);
    f.x = Math.max(60, Math.min(1300, f.x)); f.y = Math.max(100, Math.min(690, f.y));
    if (f.drop({ area, room }) !== 'fly') continue;
    const t = run(f, 12, 1 / 60, () => assert.ok(inside(f) && Number.isFinite(f.angle + f.loose + f.squash + f.eyes[0]), `left the screen: ${f.x} ${f.y}`));
    assert.ok(f.mode === 'rest' && t < 10.5, `still moving after ${t}`);
    assert.ok(f.angle === 0 && Math.abs(f.y - room.bottom) < 1 && f.x >= room.left && f.x <= room.right, `ended at ${f.x} ${f.y}`);
    assert.ok(f.hits.length > 0);
  }
});

test('every bounce is lower than the one before', () => {
  const f = new Flyer({ x: 600, y: 200 });
  f.area = area; f.room = room; f.start('fly');
  const tops = [];
  let last = -1;
  run(f, 8, 1 / 240, () => { if (last < 0 && f.vy >= 0) tops.push(f.y); last = f.vy; });
  assert.ok(tops.length >= 2);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] > tops[i - 1]);
});

test('a slow screen gives the same flight as a fast one', () => {
  const [a, b] = [1 / 30, 1 / 144].map((dt) => {
    const f = new Flyer({ x: 600, y: 300 });
    f.area = area; f.room = room; f.start('fly'); Object.assign(f, { vx: 900, vy: -700, spin: 4 });
    run(f, 1, dt);
    return f;
  });
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 25);
});

test('shaking him makes him dizzy, carrying him does not', () => {
  const shaken = new Flyer({ x: 600, y: 300 });
  carry(shaken, [0, -40], (t) => [Math.sin(t * 22) * 90, 0], 1.4);
  assert.ok(shaken.dizzy);
  const carried = new Flyer({ x: 200, y: 300 });
  carry(carried, [0, -40], (t) => [t * 400, Math.sin(t * 3) * 40], 2);
  assert.ok(!carried.dizzy);
});

test('when the laptop shakes he tumbles and comes back to his own place', () => {
  for (const power of [0.3, 0.6, 1]) {
    for (const dir of [-1, 1]) {
      const home = { x: 1200, y: 400 };
      const f = new Flyer(home);
      f.jolt({ power, dir, area, home });
      let far = 0;
      run(f, 10, 1 / 60, () => { far = Math.max(far, Math.hypot(f.x - home.x, f.y - home.y)); });
      assert.ok(far > 5, `moved only ${far}`);
      assert.ok(f.mode === 'rest' && Math.hypot(f.x - home.x, f.y - home.y) < 1);
    }
  }
});
