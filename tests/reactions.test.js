import test from 'node:test';
import assert from 'node:assert/strict';
import { Reactions } from '../web/reactions.js';

const calm = { smile: 0.1, jaw: 0, brow: 0, wink: 0, front: true };
/** Feeds looks at four a second and returns [time, name] for every answer. */
function play(r, script, studying = false, from = 0) {
  const out = [];
  let t = from;
  for (const [sec, look] of script) {
    for (let i = 0; i < sec * 4; i++, t += 0.25) {
      const { sign, ...face } = look;
      const name = r.read({ t, ...calm, ...face, ...(i % 2 === 0 ? { sign: sign ?? null } : {}) }, studying);
      if (name) out.push([t, name]);
    }
  }
  return out;
}
const names = (list) => list.map(([, n]) => n);

test('answers a smile and a thumbs up once each', () => {
  assert.deepEqual(names(play(new Reactions(), [[2, {}], [2, { smile: 0.9 }], [4, {}], [2, { sign: 'Thumb_Up' }], [2, {}]])), ['smile', 'thumbs']);
});

test('a single wrong look is not enough', () => {
  assert.deepEqual(play(new Reactions(), [[2, {}], [0.25, { smile: 0.9 }], [1, {}], [0.25, { sign: 'Victory' }], [2, {}]]), []);
});

test('a face that always looks a little smiley does not count as a smile', () => {
  assert.deepEqual(play(new Reactions(), [[60, { smile: 0.48 }], [30, { smile: 0.66 }]]), []);
});

test('talking is not a yawn', () => {
  const talk = Array.from({ length: 10 }, () => [[0.5, { jaw: 0.6 }], [0.25, { jaw: 0.1 }]]).flat();
  assert.deepEqual(play(new Reactions(), talk), []);
  assert.deepEqual(names(play(new Reactions(), [[1, {}], [3, { jaw: 0.8 }]])), ['yawn']);
});

test('while studying, signs that a writing hand can make are ignored', () => {
  const script = [[1, {}], [2, { sign: 'Closed_Fist' }], [4, {}], [2, { sign: 'Pointing_Up' }]];
  assert.deepEqual(play(new Reactions(), script, true), []);
  assert.deepEqual(names(play(new Reactions(), script)), ['bump', 'point']);
});

test('playing during a block gets a no, then silence', () => {
  const r = new Reactions();
  const signs = ['Thumb_Up', 'Victory', 'Open_Palm', 'ILoveYou', 'Thumb_Down', 'Thumb_Up', 'Victory'];
  const got = play(r, signs.flatMap((sign) => [[1, { sign }], [4, {}]]), true);
  assert.deepEqual(names(got), ['thumbs', 'victory', 'wave', 'love', 'enough']);
  assert.deepEqual(names(play(r, [[1, { sign: 'Thumb_Up' }]], true, 400)), ['thumbs'], 'friends again later');
});
