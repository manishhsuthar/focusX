import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLOURS, OUTFIT, WARDROBE, greeting, holiday, isLate, lookFor, nextExam, outfitFrom, partOfDay } from '../web/looks.js';

const at = (month, day, hour, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();

test('the day has a morning, an afternoon, an evening and a night', () => {
  const parts = Array.from({ length: 24 }, (_, hour) => partOfDay(at(3, 10, hour)));
  assert.equal(parts[4], 'night'); assert.equal(parts[5], 'morning'); assert.equal(parts[11], 'morning'); assert.equal(parts[12], 'afternoon');
  assert.equal(parts[17], 'evening'); assert.equal(parts[20], 'evening'); assert.equal(parts[21], 'night');
  assert.deepEqual([22, 23, 0, 3, 4].map((hour) => isLate(at(3, 10, hour))), [false, true, true, true, false]);
});

test('Christmas brings a red scarf, a Santa hat and snow, but no moving snow while you study', () => {
  const look = lookFor(OUTFIT, at(12, 25, 14));
  assert.deepEqual([look.neck, look.head, look.snow], ['scarf', 'santa', 'on']);
  assert.equal(lookFor(OUTFIT, at(12, 25, 14), { studying: true }).snow, 'none');
  assert.deepEqual([holiday(at(12, 14, 9)), holiday(at(12, 15, 9)), holiday(at(12, 31, 9)), holiday(at(1, 1, 9)), holiday(at(1, 2, 9))], [null, 'christmas', 'newyear', 'newyear', null]);
});

test('your own choice always wins over the day', () => {
  const look = lookFor({ ...OUTFIT, head: 'cap', neck: 'none', eyes: 'round' }, at(12, 25, 14), { exam: { name: 'Physics', days: 0 } });
  assert.deepEqual([look.head, look.neck, look.eyes], ['cap', 'none', 'round']);
});

test('exam day has its own hat, and he sleeps in a nightcap', () => {
  assert.equal(lookFor(OUTFIT, at(12, 25, 9), { exam: { name: 'Physics', days: 0 } }).head, 'grad');
  assert.equal(lookFor(OUTFIT, at(3, 10, 22), { asleep: true }).head, 'nightcap');
  assert.equal(lookFor(OUTFIT, at(3, 10, 22)).head, 'none');
});

test('broken or old saved outfits are repaired', () => {
  assert.deepEqual(outfitFrom(undefined), OUTFIT);
  assert.deepEqual(outfitFrom({ colour: 'plaid', head: 'crown', eyes: 'toString' }), { ...OUTFIT, head: 'crown' });
  assert.deepEqual(['hue-0', 'hue-360', 'hue-361', 'hue-x'].map((colour) => outfitFrom({ colour }).colour), ['hue-0', 'hue-360', 'natural', 'natural']);
});

test('the greeting knows the hour and the next exam', () => {
  const subjects = [{ name: 'Old', exam: '2026-03-01' }, { name: 'Gone', exam: '2026-03-11', archived: true }, { name: 'Maths', exam: '2026-03-14' }, { name: 'Physics', exam: '2026-03-12' }, { name: 'Art' }];
  const exam = nextExam(subjects, at(3, 10, 9));
  assert.deepEqual(exam, { name: 'Physics', days: 2 });
  assert.match(greeting(at(3, 10, 9), exam), /^Good morning!.* 2 days to Physics\.$/);
  assert.match(greeting(at(3, 11, 9), nextExam(subjects, at(3, 11, 9))), /tomorrow/);
  assert.match(greeting(at(3, 12, 23), nextExam(subjects, at(3, 12, 23))), /today/);
  assert.match(greeting(at(3, 10, 23, 30), exam), /late/);
  assert.equal(greeting(at(12, 25, 10), null), 'Merry Christmas!');
  assert.match(greeting(at(3, 10, 9), exam, 'Asha'), /^Good morning, Asha! /);
  assert.equal(greeting(at(1, 1, 10), null), 'Happy New Year!');
  assert.equal(nextExam([], at(3, 10, 9)), null);
});

test('everything in the wardrobe is drawn', () => {
  const art = readFileSync(new URL('../web/hoot.js', import.meta.url), 'utf8');
  for (const [slot, { items }] of Object.entries(WARDROBE)) {
    for (const item of Object.keys(items)) {
      if (item === 'auto' || item === 'none') continue;
      if (slot === 'colour') assert.ok(item === 'natural' || COLOURS[item], item);
      else assert.ok(art.includes(`wear('${slot}', '${item}'`), `${slot} ${item}`);
    }
  }
});

test('music puts headphones on, but never over your own choice', () => {
  const noon = new Date(2026, 11, 25, 12).getTime();
  assert.equal(lookFor(OUTFIT, noon, { music: true }).head, 'headphones');
  assert.equal(lookFor(OUTFIT, noon).head, 'santa');
  for (const head of ['none', 'crown']) assert.equal(lookFor({ ...OUTFIT, head }, noon, { music: true }).head, head);
});
