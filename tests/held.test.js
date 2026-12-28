import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FRIENDS } from '../web/friends.js';
import { Held, REMARKS, handSquares, remark, worthSaying } from '../web/held.js';

const { things, size } = JSON.parse(readFileSync(new URL('../web/things.json', import.meta.url), 'utf8'));
const icons = readFileSync(new URL('../web/icons.css', import.meta.url), 'utf8');
const show = (held, name, from, to, { studying = false, sure = 0.9, step = 1 } = {}) => {
  const said = [];
  for (let t = from; t <= to; t += step) { const r = held.read({ name, sure }, t, studying); if (r) said.push([r, t]); }
  return said;
};

test('a thing gets one remark, after two equal answers', () => {
  assert.deepEqual(show(new Held(), 'calculator', 0, 60), [['calculator', 1]]);
});

test('a guess, an empty hand and one lucky answer get none', () => {
  assert.deepEqual(show(new Held(), 'phone', 0, 30, { sure: 0.5 }), []);
  assert.deepEqual(show(new Held(), 'empty', 0, 30), []);
  assert.deepEqual(show(new Held(), 'keyboard', 0, 30), []);
  const held = new Held();
  for (const [t, name] of ['phone', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'phone', 'empty'].entries()) assert.equal(held.read({ name, sure: 0.9 }, t, false), null);
});

test('the next thing gets its own remark, and the first one again after you put it down', () => {
  const held = new Held();
  assert.equal(show(held, 'money', 0, 3).length, 1);
  assert.equal(show(held, 'watch', 5, 8).length, 1);
  assert.equal(show(held, 'money', 40, 43).length, 1);
});

test('while you study your friend stays quiet for two minutes, and does not repeat himself', () => {
  const held = new Held();
  assert.equal(show(held, 'cup', 0, 5, { studying: true }).length, 1);
  assert.equal(show(held, 'food', 30, 40, { studying: true }).length, 0);
  assert.equal(show(held, 'keys', 130, 135, { studying: true }).length, 1);
  assert.equal(show(held, 'cup', 300, 310, { studying: true }).length, 0);
});

test('things you study with get no remark at the wrong moment', () => {
  assert.equal(worthSaying('pen', true, 'book', true), false);
  assert.equal(worthSaying('pen', true, 'screen', true), true);
  assert.equal(worthSaying('book', true, 'book', true), false);
  assert.equal(worthSaying('phone', true, 'screen', false), false);
  assert.equal(worthSaying('pen', false), true);
});

test('every thing the model knows has a remark and an icon, or is there to be ignored', () => {
  const ignored = ['paper', 'keyboard', 'empty'];
  assert.deepEqual(Object.keys(things).filter((t) => !ignored.includes(t)).sort(), Object.keys(REMARKS).sort());
  for (const name of Object.keys(REMARKS)) assert.ok(icons.includes(`[data-icon="${name}"]`), name);
  for (const text of Object.values(things)) assert.equal(Buffer.from(text, 'base64').length, 512 * 4);
  assert.equal(size, 384);
});

test('every friend has something to say, and the lines take turns', () => {
  for (const kind of Object.keys(FRIENDS)) for (const name of Object.keys(REMARKS)) for (let n = 0; n < 4; n++) assert.ok(remark(name, kind, n).length > 5);
  assert.notEqual(remark('mouse', 'cat', 0), remark('mouse', 'cat', 1));
  assert.match(remark('mouse', 'cat'), /chase/);
});

test('the cut is a square around the hand, bigger than the hand', () => {
  const [square] = handSquares([[{ x: 0.4, y: 0.5 }, { x: 0.5, y: 0.7 }]], null, 4 / 3);
  assert.ok(Math.abs(square.size - 0.2 * 2.6) < 1e-9);
  assert.ok(Math.abs(square.x + square.size / 2 - 0.6) < 1e-9);
  assert.ok(Math.abs(square.y + square.size / 2 - 0.6) < 1e-9);
});

test('the body tracker adds a hand only when it is in the picture and not found yet', () => {
  const body = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  Object.assign(body[15], { x: 0.3, y: 0.8, visibility: 0.9 });
  Object.assign(body[17], { x: 0.33, y: 0.72, visibility: 0.9 });
  Object.assign(body[19], { x: 0.34, y: 0.7, visibility: 0.9 });
  assert.equal(handSquares([], body, 4 / 3).length, 1);
  assert.equal(handSquares([[{ x: 0.3, y: 0.65 }, { x: 0.38, y: 0.82 }]], body, 4 / 3).length, 1);
  assert.equal(handSquares([[{ x: 0.8, y: 0.2 }, { x: 0.9, y: 0.3 }]], body, 4 / 3).length, 2);
  body[17].y = body[19].y = 1.2;
  assert.equal(handSquares([], body, 4 / 3).length, 0);
});
