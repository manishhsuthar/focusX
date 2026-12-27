// Numbers for the report. Pure functions over the saved log.
import { FOCUS, isDistraction } from './engine.js';

export const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };

export function daysUntil(isoDate, now = Date.now()) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
}

export function lastDays(n, now = Date.now()) {
  const noon = new Date(now).setHours(12, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => dayKey(addDays(noon, i - n + 1)));
}

export function select(blocks, { days = null, subjectId = null } = {}) {
  const set = days && new Set(days);
  return blocks.filter((b) => (!set || set.has(dayKey(b.start))) && (!subjectId || b.subjectId === subjectId));
}

export function totals(blocks) {
  const sum = (f) => blocks.reduce((n, b) => n + f(b), 0);
  const focused = sum((b) => b.focusedSec);
  const away = sum((b) => b.awaySec);
  const seat = focused + away;
  return {
    blocks: blocks.length,
    focused, away, seat,
    screen: sum((b) => b.time.screen || 0),
    book: sum((b) => b.time.book || 0),
    washroom: sum((b) => b.time.washroom || 0),
    youtube: sum((b) => b.youtubeSec || 0),
    distractions: sum((b) => b.distractions.length),
    score: seat ? focused / seat : null,
    bestStreak: blocks.reduce((n, b) => Math.max(n, b.bestStreak), 0),
  };
}

export function byDay(blocks, days) {
  const map = new Map(days.map((d) => [d, {}]));
  for (const b of blocks) {
    const row = map.get(dayKey(b.start));
    if (row) row[b.subjectId] = (row[b.subjectId] || 0) + b.focusedSec;
  }
  return days.map((day) => ({ day, parts: map.get(day), total: Object.values(map.get(day)).reduce((a, c) => a + c, 0) }));
}

/** Focused and distracted seconds in each clock hour, splitting time that crosses the hour. */
export function byHour(blocks) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, focused: 0, away: 0 }));
  for (const b of blocks) {
    for (const [from, to, state] of b.segments) {
      const key = FOCUS.has(state) ? 'focused' : isDistraction(state) ? 'away' : null;
      if (!key) continue;
      let t = b.start + from * 1000;
      const end = b.start + to * 1000;
      while (t < end) {
        const next = new Date(t); next.setMinutes(60, 0, 0);
        const stop = Math.min(end, next.getTime());
        hours[new Date(t).getHours()][key] += (stop - t) / 1000;
        t = stop;
      }
    }
  }
  return hours;
}

/** Minutes lost per reason. Your own answer wins over what the camera guessed. */
export function byCause(blocks) {
  const sum = {};
  for (const b of blocks) {
    for (const d of b.distractions) {
      const cause = ['phone', 'youtube', 'sleepy'].includes(d.kind) ? d.kind : b.cause || 'unknown';
      sum[cause] = (sum[cause] || 0) + d.sec;
    }
  }
  return Object.entries(sum).map(([cause, sec]) => ({ cause, sec })).sort((a, b) => b.sec - a.sec);
}

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/** Plain facts worth acting on, each only when there is enough data behind it. */
export function insights(blocks) {
  const out = [];
  const firsts = blocks.filter((b) => b.distractions.length).map((b) => b.distractions[0].at / 60);
  if (firsts.length >= 3) {
    const m = Math.max(1, Math.round(median(firsts)));
    out.push(m < 20
      ? `You usually drift for the first time about ${m} min in. Try blocks of ${Math.max(10, Math.min(25, Math.ceil(m / 5) * 5 + 5))} min for now.`
      : `You usually hold focus for about ${m} min before the first drift. That is a strong base.`);
  }
  const hours = byHour(blocks).filter((h) => h.focused + h.away >= 20 * 60)
    .map((h) => ({ ...h, score: h.focused / (h.focused + h.away) })).sort((a, b) => b.score - a.score);
  if (hours.length >= 3 && hours[0].score - hours.at(-1).score >= 0.1) {
    out.push(`You focus best around ${hours[0].hour}:00 and worst around ${hours.at(-1).hour}:00. Put the hardest topic at your best time.`);
  }
  const t = totals(blocks);
  if (t.screen + t.book > 3600) {
    const share = Math.round((t.book / (t.screen + t.book)) * 100);
    out.push(`${share}% of your focused time was on the book, ${100 - share}% on the laptop.`);
  }
  return out;
}

export function toCSV(blocks, subjects) {
  const name = new Map(subjects.map((s) => [s.id, s.name]));
  // A leading =, +, - or @ would run as a formula in a spreadsheet.
  const cell = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const min = (s) => Math.round((s || 0) / 6) / 10;
  const time = (ms) => new Date(ms).toTimeString().slice(0, 5);
  const rows = [['date', 'start', 'end', 'subject', 'topic', 'planned_min', 'focused_min', 'laptop_min', 'book_min',
    'distracted_min', 'times_distracted', 'washroom_min', 'youtube_study_min', 'longest_streak_min', 'main_reason', 'what_i_learned']];
  for (const b of blocks) {
    rows.push([dayKey(b.start), time(b.start), time(b.end), name.get(b.subjectId) ?? 'Deleted subject', b.topic || '',
      min(b.plannedSec), min(b.focusedSec), min(b.time.screen), min(b.time.book), min(b.awaySec), b.distractions.length,
      min(b.time.washroom), min(b.youtubeSec), min(b.bestStreak), b.cause || '', b.recall || '']);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
