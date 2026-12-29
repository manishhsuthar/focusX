import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { bringHome, join } from '../desktop/join.js';

const block = (id, start, subjectId = 'p') => ({ id, start, subjectId, focusedSec: 60 });
const MINE = {
  rev: 7, subjects: [{ id: 'p', name: 'Physics', slot: 0 }], blocks: [block('a', 100), block('b', 300)], breaks: [{ start: 200 }], thoughts: [], calibration: { yaw: 1 },
  settings: { breakMin: 10, theme: 'dark', friend: { kind: 'panda', name: 'Bunny', size: 'big' }, outfit: { head: 'beanie' } },
};
const OTHER = {
  rev: 31, subjects: [{ id: 'x', name: 'physics ', slot: 0 }, { id: 'c', name: 'Chemistry', slot: 1 }], blocks: [block('n', 250, 'x'), block('m', 400, 'c')], breaks: [], thoughts: [{ at: 5, text: 'call' }], calibration: null,
  settings: { breakMin: 5, theme: 'auto', things: true, met: true, friend: { kind: 'panda', name: 'Bao', size: 'big' }, outfit: { head: 'headphones' } },
};

/** Two folders with a log each. Times are in seconds. */
function logs(mine, mineAt, other, otherAt) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'focusx-join-'));
  const [here, there] = ['here', 'there'].map((name) => path.join(root, name));
  for (const [folder, doc, at] of [[here, mine, mineAt], [there, other, otherAt]]) {
    if (!doc) continue;
    mkdirSync(folder);
    writeFileSync(path.join(folder, 'focusx.json'), typeof doc === 'string' ? doc : JSON.stringify(doc));
    utimesSync(path.join(folder, 'focusx.json'), at, at);
  }
  return { root, here, there, read: () => JSON.parse(readFileSync(path.join(here, 'focusx.json'), 'utf8')) };
}

test('all study is there, in order, under the right subject', () => {
  const doc = join(MINE, OTHER);
  assert.deepEqual(doc.blocks.map((b) => [b.id, b.subjectId]), [['a', 'p'], ['n', 'p'], ['b', 'p'], ['m', 'c']]);
  assert.deepEqual(doc.subjects.map((s) => [s.name, s.slot]), [['Physics', 0], ['Chemistry', 1]]);
  assert.equal(doc.thoughts.length, 1);
  assert.deepEqual(doc.calibration, { yaw: 1 });
  assert.equal(doc.rev, 7);
  assert.deepEqual(join(doc, OTHER).blocks, doc.blocks, 'a second time adds nothing');
});

test('the look you saw last stays, your other settings do not change', () => {
  const late = join(MINE, OTHER, true).settings;
  assert.deepEqual([late.friend.name, late.outfit.head, late.theme, late.breakMin, late.things], ['Bao', 'headphones', 'auto', 10, true]);
  const early = join(MINE, OTHER, false).settings;
  assert.deepEqual([early.friend.name, early.outfit.head, early.theme, early.met], ['Bunny', 'beanie', 'dark', true]);
});

test('joins once, keeps a backup and leaves the other log alone', async () => {
  const { root, here, there, read } = logs(MINE, 1000, OTHER, 2000);
  assert.equal(await bringHome(here, there), true);
  assert.equal(read().settings.friend.name, 'Bao');
  assert.equal(read().blocks.length, 4);
  const backup = readdirSync(here).find((name) => name.startsWith('backup-'));
  assert.deepEqual(JSON.parse(readFileSync(path.join(here, backup), 'utf8')), MINE);
  assert.deepEqual(JSON.parse(readFileSync(path.join(there, 'focusx.json'), 'utf8')), OTHER);
  const saved = read();
  writeFileSync(path.join(here, 'focusx.json'), JSON.stringify({ ...saved, settings: { friend: { kind: 'fox' } } }));
  assert.equal(await bringHome(here, there), false);
  assert.equal(read().settings.friend.kind, 'fox', 'what you choose later is never replaced');
  rmSync(root, { recursive: true });
});

test('no log here yet: the other one becomes yours', async () => {
  const { root, here, there, read } = logs(null, 0, OTHER, 2000);
  assert.equal(await bringHome(here, there), true);
  assert.equal(read().settings.friend.name, 'Bao');
  assert.equal(read().blocks.length, 2);
  rmSync(root, { recursive: true });
});

test('nothing to bring, or a damaged log, changes nothing', async () => {
  for (const other of [null, { rev: 1, settings: { theme: 'auto' }, subjects: [], blocks: [] }]) {
    const { root, here, there, read } = logs(MINE, 1000, other, 2000);
    assert.equal(await bringHome(here, there), false);
    assert.deepEqual(read(), MINE);
    assert.ok(existsSync(path.join(here, 'joined')));
    rmSync(root, { recursive: true });
  }
  for (const pair of [[MINE, '{"rev":'], ['{"rev":', OTHER]]) {
    const { root, here, there } = logs(pair[0], 1000, pair[1], 2000);
    const before = readFileSync(path.join(here, 'focusx.json'), 'utf8');
    await assert.rejects(bringHome(here, there), SyntaxError);
    assert.equal(readFileSync(path.join(here, 'focusx.json'), 'utf8'), before);
    assert.ok(!existsSync(path.join(here, 'joined')));
    rmSync(root, { recursive: true });
  }
});
