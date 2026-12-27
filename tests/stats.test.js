import test from 'node:test';
import assert from 'node:assert/strict';
import { byCause, byDay, byHour, dayKey, daysUntil, insights, lastDays, select, toCSV, totals } from '../web/stats.js';

const at = (d, hh, mm) => new Date(2026, 11, d, hh, mm).getTime();
const block = (o) => ({ id: 'x', subjectId: 'p', topic: '', plannedSec: 1500, start: at(27, 10, 0), end: at(27, 10, 30), focusedSec: 1500, awaySec: 300,
  time: { screen: 500, book: 1000, away: 300 }, bestStreak: 900, segments: [[0, 1500, 'book'], [1500, 1800, 'away']], distractions: [{ at: 1500, sec: 300, kind: 'away' }], ...o });

test('days, ranges and countdowns use local dates', () => {
  assert.equal(dayKey(at(27, 23, 59)), '2026-12-27');
  assert.deepEqual(lastDays(3, at(27, 0, 5)), ['2026-12-25', '2026-12-26', '2026-12-27']);
  assert.equal(daysUntil('2027-01-02', at(27, 23, 0)), 6);
  assert.equal(daysUntil('2026-12-27', at(27, 1, 0)), 0);
});

test('totals and filters', () => {
  const blocks = [block(), block({ subjectId: 'm', start: at(26, 9, 0) })];
  assert.equal(select(blocks, { days: ['2026-12-27'] }).length, 1);
  assert.equal(select(blocks, { subjectId: 'm' }).length, 1);
  const t = totals(blocks);
  assert.equal(t.focused, 3000);
  assert.equal(t.score.toFixed(3), '0.833');
  assert.equal(totals([]).score, null);
  assert.deepEqual(byDay(blocks, ['2026-12-26', '2026-12-27']).map((d) => d.total), [1500, 1500]);
});

test('time that crosses the hour is split', () => {
  const hours = byHour([block({ start: at(27, 9, 50), segments: [[0, 1200, 'screen'], [1200, 1500, 'washroom'], [1500, 1800, 'away']] })]);
  assert.equal(Math.round(hours[9].focused), 600);
  assert.equal(Math.round(hours[10].focused), 600);
  assert.equal(Math.round(hours[10].away), 300);
});

test('your own reason is used, except where the camera knows better', () => {
  const d = [{ at: 0, sec: 60, kind: 'away' }, { at: 90, sec: 30, kind: 'phone' }];
  assert.deepEqual(byCause([block({ cause: 'pen', distractions: d })]), [{ cause: 'pen', sec: 60 }, { cause: 'phone', sec: 30 }]);
  assert.equal(byCause([block()])[0].cause, 'unknown');
});

test('no advice from too little data', () => {
  assert.deepEqual(insights([block()]), []);
  assert.match(insights([1, 2, 3].map(() => block({ distractions: [{ at: 480, sec: 60, kind: 'away' }] })))[0], /8 min/);
});

test('CSV is quoted and cannot run formulas', () => {
  const csv = toCSV([block({ topic: '=1+1', recall: 'Line "one"\nline two' })], [{ id: 'p', name: 'Physics, 2nd paper' }]);
  assert.ok(csv.includes('"Physics, 2nd paper"'));
  assert.ok(csv.includes(",'=1+1,"));
  assert.ok(csv.includes('"Line ""one""\nline two"'));
});
