import test from 'node:test';
import assert from 'node:assert/strict';
import { FRIENDS, LONGEST_NAME, changeFriend, friendFrom } from '../web/friends.js';

test('there are several characters, each with its own name and colour', () => {
  const all = Object.values(FRIENDS);
  assert.ok(all.length >= 8);
  for (const key of ['label', 'name', 'fur']) assert.equal(new Set(all.map((f) => f[key])).size, all.length, key);
  for (const f of all) assert.ok(typeof f.back === 'function' && typeof f.nose === 'function' && f.name.length <= LONGEST_NAME);
});

test('without a saved friend it is Hoot the owl', () => {
  assert.deepEqual(friendFrom(undefined), { kind: 'owl', name: 'Hoot', size: 'normal' });
  assert.deepEqual(friendFrom({ kind: 'toString', name: 42, size: 'huge' }), { kind: 'owl', name: 'Hoot', size: 'normal' });
});

test('names are tidied, not trusted', () => {
  assert.equal(friendFrom({ kind: 'cat', name: '  Sir \n Purr   ' }).name, 'Sir Purr');
  assert.equal(friendFrom({ kind: 'cat', name: '   ' }).name, 'Miso');
  assert.equal([...friendFrom({ name: '🦊'.repeat(40) }).name].length, LONGEST_NAME);
});

test('a name you did not choose follows the character, your own name stays', () => {
  const cat = changeFriend(friendFrom(null), { kind: 'cat' });
  assert.deepEqual(cat, { kind: 'cat', name: 'Miso', size: 'normal' });
  const mine = changeFriend(cat, { name: 'Tiger' });
  assert.equal(changeFriend(mine, { kind: 'fox' }).name, 'Tiger');
  assert.equal(changeFriend(mine, { size: 'big' }).size, 'big');
});
