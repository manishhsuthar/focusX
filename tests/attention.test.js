import test from 'node:test';
import assert from 'node:assert/strict';
import { createAttention, gazeFrom, headFromBody, fit, locate, middle, biggest } from '../web/attention.js';

const calibration = {
  screen: { yaw: 0, pitch: -5 }, book: { yaw: 15, pitch: -40 }, reach: 1,
  body: { screen: { yaw: 0, pitch: -10 }, book: { yaw: 12, pitch: -50 } },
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

test('shut eyes count as sleepy at the laptop but not at the book', () => {
  const atScreen = reader(), atBook = reader();
  let a, b;
  for (let t = 0; t <= 4; t += 0.25) {
    a = atScreen(face(t, 0, -5, { eyesShut: true }));
    b = atBook(face(t, 15, -40, { eyesShut: true }));
  }
  assert.equal(a, 'sleepy');
  assert.equal(b, 'book');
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
