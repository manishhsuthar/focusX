import test from 'node:test';
import assert from 'node:assert/strict';
import { createAttention, relearnBook, splitFor, eyeOpening, gazeFrom, headFromBody, fit, locate, middle, biggest } from '../web/attention.js';

const calibration = {
  screen: { yaw: 0, pitch: -5 }, book: { yaw: 15, pitch: -40 }, reach: 1,
  body: { screen: { yaw: 0, pitch: -10 }, book: { yaw: 12, pitch: -50 } },
  head: { screen: { yaw: 0, pitch: -5 }, book: { yaw: 14, pitch: -32 } }, eyes: { screen: 0.3, book: 0.22 },
};
const reader = (o) => createAttention({ calibration, ...o });
const face = (t, yaw, pitch, more) => ({ t, face: true, yaw, pitch, body: null, objects: null, ...more });
const none = (t, objects = null) => ({ t, face: false, body: null, objects });
const body = (t, yaw, pitch) => ({ t, face: false, body: { yaw, pitch }, objects: null });

test('laptop, book and the way between them count as work', () => {
  assert.equal(reader()(face(0, 2, -6)), 'screen');
  assert.equal(reader()(face(0, 14, -38)), 'book');
  assert.equal(locate({ yaw: 7, pitch: -22 }, calibration).off < 1, true);
  assert.equal(reader()(face(0, 16, -47)), 'book', 'a book pulled closer than set-up');
  assert.equal(reader()(face(0, 15, -2)), 'screen', 'the edge of the laptop screen');
});

test('looking to the side or up is away', () => {
  assert.equal(reader()(face(0, 50, -5)), 'away');
  assert.equal(reader()(face(0, -45, -5)), 'away');
  assert.equal(reader()(face(0, 0, 12)), 'away');
  assert.equal(reader()(face(0, -25, -5)), 'away', 'a head that reads 25 degrees is clearly turned');
});

test('strictness changes the size of the zone', () => {
  assert.equal(reader({ level: 'strict' })(face(0, -17, -5)), 'away');
  assert.equal(reader({ level: 'normal' })(face(0, -17, -5)), 'screen');
  assert.equal(reader({ level: 'relaxed' })(face(0, -24, -5)), 'screen');
});

test('a hidden face is a book only if the head points down at it', () => {
  const read = reader();
  read(face(0, 0, -5));
  assert.equal(read(body(1, 12, -48)), 'book');
  assert.equal(read(body(2, 60, -15)), 'away');
  assert.equal(read(body(3, 0, -10)), 'away', 'a face towards the screen would be visible');
});

test('turning away so fast that the face vanishes is away, not a book', () => {
  const read = reader();
  read(face(0, 2, -5, { objects: { person: true, phone: false } }));
  for (let t = 0.25; t < 30; t += 0.25) assert.equal(read(none(t, { person: true, phone: false })), 'away');
});

test('a face hidden for 8 minutes needs a check', () => {
  const read = reader();
  read(face(0, 14, -36));
  assert.equal(read(body(470, 12, -48)), 'book');
  assert.equal(read(body(490, 12, -48)), 'away');
});

test('set-up: face hidden at the book takes the direction from the body', () => {
  const screen = { face: { yaw: 2, pitch: -5 }, body: { yaw: 1, pitch: -10 } };
  const { calibration: c } = fit({ screen, book: { face: null, body: { yaw: 5, pitch: -50 } } });
  assert.deepEqual(c.book, { yaw: 6, pitch: -45 });
  assert.equal(fit({ screen, book: { face: null, body: null } }).problem, 'book');
  assert.equal(fit({ screen, book: { face: null, body: { yaw: 1, pitch: -12 } } }).problem, 'book', 'the body barely moved');
  assert.equal(fit({ screen: { face: null, body: null } }).problem, 'screen');
});

test('set-up: a book beside the screen shares its zone', () => {
  const screen = { face: { yaw: 2, pitch: -10 }, body: null };
  assert.equal(fit({ screen, book: { face: { yaw: 4, pitch: -12 }, body: null } }).oneZone, true);
  assert.equal(fit({ screen, book: { face: { yaw: 4, pitch: -30 }, body: null } }).oneZone, false);
});

test('follows you, not a poster or someone behind you', () => {
  assert.equal(biggest([{ size: 0.2 }, { size: 0.5 }, { size: 0.1 }]), 1);
  assert.equal(biggest([]), -1);
  const read = reader({ calibration: { ...calibration, mine: { x: 0.66, y: 0.5, size: 0.4 } } });
  assert.equal(read(face(0, 0, -5, { x: 0.7, y: 0.55, size: 0.38 })), 'screen');
  assert.equal(read(face(1, 0, -5, { x: 0.7, y: 0.55, size: 0.15 })), 'away', 'too small to be you');
  assert.equal(read(face(2, 0, -5, { x: 0.1, y: 0.05, size: 0.3 })), 'away', 'too far from your seat');
});

test('set-up: the zone shrinks to fit how little you turn', () => {
  const screen = { face: { yaw: 0, pitch: -5 }, body: null };
  const at = (yaw) => fit({ screen, away: { face: { yaw, pitch: -5 }, body: null } });
  assert.equal(at(60).calibration.reach, 1);
  assert.ok(at(22).calibration.reach < 0.8);
  assert.equal(createAttention({ calibration: at(22).calibration })(face(0, 18, -5)), 'away');
  assert.equal(at(8).problem, 'away', 'too close to the screen to tell apart');
  assert.equal(fit({ screen, away: { face: null, body: null } }).calibration.reach, 1, 'a vanished face is already away');
});

test('an empty chair is gone', () => {
  const read = reader();
  read(face(0, 0, -5));
  assert.equal(read(none(12, { person: false, phone: false })), 'gone');
});

test('a phone must be seen twice, and can be turned off', () => {
  const seen = { person: true, phone: true };
  const read = reader();
  assert.equal(read(face(0, 0, -5, { objects: seen })), 'screen');
  assert.equal(read(face(2, 0, -5, { objects: seen })), 'phone');
  assert.equal(read(face(3, 0, -5)), 'phone');
  assert.equal(read(face(4, 0, -5, { objects: { person: true, phone: false } })), 'screen');
  const off = reader({ watchPhone: false });
  off(face(0, 0, -5, { objects: seen }));
  assert.equal(off(face(2, 0, -5, { objects: seen })), 'screen');
});

/** Feeds four looks a second and returns every answer. */
const watch = (read, sec, look, from = 0) => Array.from({ length: sec * 4 }, (_, i) => read(face(from + i / 4, look.yaw, look.pitch, look)));
const open = { yaw: 0, pitch: -5, headYaw: 0, headPitch: -5, open: 0.3 };
const shut = { yaw: 0, pitch: -24, headYaw: 0, headPitch: -6, open: 0.08 };    // shut eyes seem to look far down
const reading = { yaw: 14, pitch: -40, headYaw: 14, headPitch: -32, open: 0.22 };

test('shut eyes are sleepy, not a book', () => {
  const read = reader();
  watch(read, 2, open);
  const got = watch(read, 4, shut, 2);
  assert.equal(got.includes('book'), false);
  assert.equal(got.indexOf('sleepy'), 5, 'after a bit more than a second');
  assert.equal(got.at(-1), 'sleepy');
  assert.equal(read(face(6, 0, -5, open)), 'screen');
});

test('blinking is not sleeping', () => {
  const read = reader();
  for (let t = 0; t < 30; t += 3) {
    assert.deepEqual([...new Set([...watch(read, 2.5, open, t), ...watch(read, 0.5, shut, t + 2.5)])], ['screen']);
  }
});

test('reading a book lowers the eyelids, and that is never sleeping', () => {
  const read = reader();
  assert.deepEqual([...new Set(watch(read, 20, reading))], ['book']);
  assert.deepEqual([...new Set(watch(read, 20, { ...reading, headPitch: -45, open: 0.05 }, 20))], ['book'], 'head lower than in the set-up');
  // Head only part of the way down, eyes doing the rest: this rang the alarm in the set-up test.
  for (const headPitch of [-24, -19, -14, -11]) {
    const got = watch(reader(), 10, { yaw: 6, pitch: headPitch - 16, headYaw: 4, headPitch, open: 0.06 });
    assert.equal(got.some((s) => s === 'sleepy' || s === 'away'), false, `head at ${headPitch}: ${[...new Set(got)]}`);
  }
});

test('the eyes go down to a book before the head does', () => {
  const read = reader();
  watch(read, 3, open);
  const got = [...watch(read, 0.75, shut, 3), ...watch(read, 6, { ...reading, headPitch: -16, open: 0.06 }, 3.75)];
  assert.equal(got.includes('sleepy'), false);
  assert.equal(got.at(-1), 'book');
});

test('sitting higher than in the set-up does not turn reading into sleeping', () => {
  const read = reader();
  watch(read, 10, { ...open, headPitch: 3, pitch: 2 });
  assert.equal(watch(read, 8, { yaw: 2, pitch: -22, headYaw: 2, headPitch: -4, open: 0.07 }, 10).includes('sleepy'), false);
});

test('someone who reads with only the eyes gets no closed-eyes alarm, a laptop-only user does', () => {
  const eyesOnly = { ...calibration, head: { screen: { yaw: 0, pitch: -5 }, book: { yaw: 0, pitch: -8 } }, eyes: { screen: 0.3, book: 0.12 } };
  assert.equal(reader({ calibration: eyesOnly }).knowsShut, false);
  assert.equal(watch(reader({ calibration: eyesOnly }), 10, shut).includes('sleepy'), false);
  const laptop = fit({ screen: { face: { yaw: 0, pitch: -5, headYaw: 0, headPitch: -5, open: 0.3 } } }).calibration;
  assert.equal(watch(reader({ calibration: laptop }), 3, shut).at(-1), 'sleepy');
});

test('a book closer to the screen than in the set-up can be learned as a book', () => {
  const look = { yaw: 5, pitch: -17, headYaw: 5, headPitch: -13, open: 0.2 };
  const before = reader();
  assert.equal(watch(before, 2, look).at(-1), 'screen');
  const split = splitFor(Array(6).fill(before.along));
  const after = reader({ calibration: { ...calibration, split } });
  assert.equal(watch(after, 2, look).at(-1), 'book');
  assert.equal(watch(after, 2, open, 5).at(-1), 'screen');
  assert.equal(after(face(10, 50, -5)), 'away', 'the alarm zone stays the same');
});

test('the test learns a book it did not know, but not a look to the side', () => {
  const f = (yaw, pitch, headPitch, open) => ({ yaw, pitch, headYaw: yaw, headPitch, open });
  const seen = { screen: { face: f(0, -10, -8, 0.3) }, book: { face: f(0, -45, -30, 0.2) }, away: { face: f(-60, -10, -8, 0.3) } };
  const looks = Array(6).fill(f(28, -30, -16, 0.08));
  assert.equal(createAttention({ calibration: fit(seen).calibration })(face(0, 28, -30, looks[0])), 'away');
  const better = relearnBook(seen, looks);
  assert.equal(createAttention({ calibration: better.calibration })(face(0, 28, -30, looks[0])), 'book');
  assert.equal(relearnBook(seen, Array(6).fill(f(2, -11, -8, 0.3))), null, 'not lower than the screen');
  assert.equal(relearnBook(seen, Array(6).fill(f(-55, -20, -12, 0.3))), null, 'where you look away');
});

test('shut eyes with a turned head are away', () => {
  assert.equal(reader()(face(0, 40, -20, { ...shut, yaw: 40, headYaw: 40 })), 'away');
});

test('narrow eyes are not shut eyes', () => {
  const read = reader({ calibration: { ...calibration, eyes: { screen: 0.18, book: 0.14 } } });
  assert.deepEqual([...new Set(watch(read, 10, { ...open, open: 0.14 }))], ['screen']);
  assert.equal(watch(read, 3, { ...shut, open: 0.05 }, 10).at(-1), 'sleepy');
});

test('eyes alone can look away', () => {
  const read = reader();
  assert.equal(read(face(0, 25, -5, { headYaw: 1, headPitch: -5, open: 0.3 })), 'away');
  assert.equal(read.byEyes, true);
  assert.equal(read(face(5, 45, -5, { headYaw: 40, headPitch: -5, open: 0.3 })), 'away');
  assert.equal(read.byEyes, false);
  assert.equal(read(face(10, 12, -5, { headYaw: 1, headPitch: -5, open: 0.3 })), 'screen', 'the edge of the screen');
});

test('set-up remembers how open your eyes are', () => {
  const f = (o) => ({ face: { yaw: 0, pitch: -10, headYaw: 1, headPitch: -8, open: 0.26, ...o }, body: null });
  const { calibration: c } = fit({ screen: f(), book: f({ pitch: -40, headPitch: -30, open: 0.2 }) });
  assert.deepEqual(c.eyes, { screen: 0.26, book: 0.2 });
  assert.deepEqual(c.head, { screen: { yaw: 1, pitch: -8 }, book: { yaw: 1, pitch: -30 } });
  assert.deepEqual(c.screen, { yaw: 0, pitch: -10 });
});

test('eye opening is height over width, on any picture shape', () => {
  const p = [];
  for (const [a, b] of [[33, 133], [362, 263]]) { p[a] = { x: 0.1, y: 0.5 }; p[b] = { x: 0.2, y: 0.5 }; }
  for (const [a, b] of [[159, 145], [158, 153], [386, 374], [385, 380]]) { p[a] = { x: 0.15, y: 0.48 }; p[b] = { x: 0.15, y: 0.52 }; }
  assert.equal(eyeOpening(p, 1).toFixed(2), '0.40');
  assert.equal(eyeOpening(p, 2).toFixed(2), '0.20');
});

test('laptop-only set-up works', () => {
  const only = fit({ screen: { face: { yaw: 0, pitch: -5 }, body: { yaw: 0, pitch: -10 } } }).calibration;
  assert.equal(reader({ calibration: only })(face(0, 3, -8)), 'screen');
  assert.equal(reader({ calibration: only })(face(0, 0, -45)), 'away');
});

test('directions: right is positive yaw, down is negative pitch', () => {
  const m = (x, y, z) => { const a = new Array(16).fill(0); [a[8], a[9], a[10]] = [x, y, z]; return a; };
  assert.equal(Math.round(gazeFrom(m(0, 0, 1)).yaw), 0);
  assert.equal(Math.round(gazeFrom(m(Math.SQRT1_2, 0, Math.SQRT1_2)).yaw), 45);
  assert.equal(Math.round(gazeFrom(m(0, -0.5, Math.sqrt(0.75))).pitch), -30);
  assert.ok(gazeFrom(m(0, 0, 1), { eyeLookDownLeft: 1, eyeLookDownRight: 1 }).pitch < -15);
  const points = Array.from({ length: 9 }, () => ({ x: 0, y: 0, z: 0 }));
  points[0] = { x: 0.1, y: 0.1, z: -0.1 };
  assert.equal(Math.round(headFromBody(points).yaw), 45);
  assert.ok(headFromBody(points).pitch < -30);
});

test('set-up ignores one stray glance', () => {
  assert.deepEqual(middle([{ yaw: 1, pitch: -5 }, { yaw: 2, pitch: -6 }, { yaw: 80, pitch: 40 }, { yaw: 0, pitch: -7 }, { yaw: 1, pitch: -5 }]), { yaw: 1, pitch: -5 });
});
