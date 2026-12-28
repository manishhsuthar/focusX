// The report page: figures, charts and notes from the saved log.
import { h, svg, withTip, duration, clockTime, STATE, stateGroup, legend } from './dom.js';
import { dayKey, lastDays, select, totals, byDay, byHour, byCause, insights, toCSV, daysUntil } from './stats.js';

const view = { range: 'today', subjectId: '' };
const RANGES = { today: 'Today', week: 'Last 7 days', month: 'Last 30 days', all: 'All time' };
// Starts at colour 4 so the first subjects never look like laptop, book or distracted.
// The order is checked for colour blindness; do not shuffle it.
const color = (s) => (s && s.slot < 8 ? `var(--s${((s.slot + 3) % 8) + 1})` : 'var(--other)');
const parseDay = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const dayName = (key, opts = { weekday: 'short', day: 'numeric' }) => parseDay(key).toLocaleDateString([], opts);

function rangeDays(blocks) {
  if (view.range === 'today') return lastDays(1);
  if (view.range === 'week') return lastDays(7);
  if (view.range === 'month') return lastDays(30);
  const first = blocks.length ? Math.min(...blocks.map((b) => b.start)) : Date.now();
  return lastDays(Math.max(7, -daysUntil(dayKey(first)) + 1));
}

const table = (head, rows) => h('div', { class: 'scroll' }, h('table', {},
  h('thead', {}, h('tr', {}, head.map((t, i) => h('th', { class: i ? 'n' : '' }, t)))),
  h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: i ? 'n' : '' }, c)))))));
const asTable = (head, rows) => h('details', {}, h('summary', {}, 'Show as table'), table(head, rows));

/** Tick steps in seconds that read as clean minutes or hours. */
function ticks(max) {
  const step = [300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600].find((s) => max / s <= 4) ?? 28800;
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}
const tickText = (s) => (s === 0 ? '0' : s % 3600 === 0 ? `${s / 3600} h` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`);

/** Columns from a zero baseline. Each column is a list of { value, color }, stacked upward. */
function columns(width, data, { height = 210, label }) {
  const pad = { l: 52, r: 4, t: 8, b: 26 };
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const scale = ticks(Math.max(...data.map((d) => d.total), 1));
  const y = (v) => pad.t + plotH - (v / scale.at(-1)) * plotH;
  const band = plotW / data.length;
  const bar = Math.min(24, Math.max(3, band * 0.62));
  const every = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 58)));
  const out = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'group', 'aria-label': label });
  for (const v of scale) {
    out.append(svg('line', { class: 'grid', x1: pad.l, x2: width - pad.r, y1: y(v), y2: y(v) }),
      svg('text', { x: pad.l - 9, y: y(v) + 4, 'text-anchor': 'end' }, tickText(v)));
  }
  data.forEach((d, i) => {
    const cx = pad.l + band * (i + 0.5);
    let base = 0;
    const parts = d.parts.filter((p) => p.value > 0);
    parts.forEach((p, j) => {
      const top = y(base + p.value);
      const bottom = y(base) - (j ? 2 : 0);
      const tall = Math.max(1, bottom - top);
      const r = j === parts.length - 1 ? Math.min(4, tall, bar / 2) : 0;
      const x0 = cx - bar / 2;
      out.append(svg('path', { fill: p.color, d: `M${x0},${top + tall}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bar - r}Q${x0 + bar},${top} ${x0 + bar},${top + r}V${top + tall}Z` }));
      base += p.value;
    });
    if (i % every === 0) out.append(svg('text', { x: cx, y: height - 6, 'text-anchor': 'middle' }, d.name));
    out.append(withTip(svg('rect', { class: 'hit', x: pad.l + band * i, y: pad.t, width: band, height: plotH }), d.tip));
  });
  return out;
}

function dayTimeline(width, blocks) {
  const pad = { l: 4, r: 4 };
  const hour = 3600e3;
  const from = new Date(Math.min(...blocks.map((b) => b.start))).setMinutes(0, 0, 0);   // local hours, also at UTC+5:30
  const to = Math.max(from + 2 * hour, from + Math.ceil((Math.max(...blocks.map((b) => b.end)) - from) / hour) * hour);
  const x = (ms) => pad.l + ((ms - from) / (to - from)) * (width - pad.l - pad.r);
  const out = svg('svg', { viewBox: `0 0 ${width} 74`, height: 74, role: 'group', 'aria-label': 'Study blocks across the day' });
  const step = Math.ceil((to - from) / hour / Math.max(2, Math.floor(width / 74)));
  for (let t = from, i = 0; t <= to; t += hour, i++) {
    out.append(svg('line', { class: 'grid', x1: x(t), x2: x(t), y1: 0, y2: 50 }));
    if (i % step === 0) out.append(svg('text', { x: x(t), y: 69, 'text-anchor': t === from ? 'start' : t === to ? 'end' : 'middle' }, clockTime(t)));
  }
  for (const b of blocks) {
    for (const [a, z, s] of b.segments) {
      out.append(svg('rect', { x: x(b.start + a * 1000), width: Math.max(0.75, x(b.start + z * 1000) - x(b.start + a * 1000)), y: 9, height: 32, fill: STATE[stateGroup(s)].color }));
    }
    out.append(withTip(svg('rect', { class: 'hit', x: x(b.start), width: Math.max(8, x(b.end) - x(b.start)), y: 0, height: 50 }), b.tip));
  }
  return out;
}

function bars(width, rows) {
  const labelW = Math.min(200, width * 0.42);
  const max = Math.max(...rows.map((r) => r.value));
  const out = svg('svg', { viewBox: `0 0 ${width} ${rows.length * 34}`, height: rows.length * 34, role: 'group', 'aria-label': 'Time lost by reason' });
  rows.forEach((r, i) => {
    const w = Math.max(3, (r.value / max) * (width - labelW - 76));
    const y = i * 34 + 8;
    out.append(svg('text', { x: 0, y: y + 13 }, r.name),
      svg('path', { fill: 'var(--s2)', d: `M${labelW},${y}h${w - Math.min(4, w)}q4,0 4,4v10q0,4 -4,4h${-(w - Math.min(4, w))}Z` }),
      svg('text', { x: labelW + w + 9, y: y + 13 }, duration(r.value)),
      withTip(svg('rect', { class: 'hit', x: 0, y: i * 34, width, height: 34 }), `${r.name}\n${duration(r.value)}`));
  });
  return out;
}

export function renderReport(page, doc, causes) {
  const again = () => renderReport(page, doc, causes);
  const days = rangeDays(doc.blocks);
  const blocks = select(doc.blocks, { days, subjectId: view.subjectId || null });
  const t = totals(blocks);
  const subject = new Map(doc.subjects.map((s) => [s.id, s]));
  const nameOf = (id) => subject.get(id)?.name ?? 'Deleted subject';
  const width = Math.max(300, page.clientWidth - parseFloat(getComputedStyle(page).paddingLeft) * 2);
  const half = width > 700 ? (width - 40) / 2 : width;

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\ufeff', toCSV(blocks, doc.subjects)], { type: 'text/csv' }));
    h('a', { href: url, download: `focusx-${view.range}-${dayKey(Date.now())}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const filters = h('div', { class: 'filters' },
    h('select', { 'aria-label': 'Time range', onchange: (e) => { view.range = e.target.value; again(); } },
      Object.entries(RANGES).map(([v, name]) => h('option', { value: v, selected: view.range === v }, name))),
    h('select', { 'aria-label': 'Subject', onchange: (e) => { view.subjectId = e.target.value; again(); } },
      h('option', { value: '' }, 'All subjects'), doc.subjects.map((s) => h('option', { value: s.id, selected: view.subjectId === s.id }, s.name))),
    blocks.length ? h('div', { class: 'end' }, h('button', { 'data-icon': 'download', onclick: download }, 'Download CSV'), h('button', { 'data-icon': 'print', onclick: () => print() }, 'Print')) : null);

  if (!blocks.length) {
    page.replaceChildren(filters, h('p', { class: 'empty' }, doc.blocks.length
      ? 'Nothing here for this range. Pick a longer one above.'
      : 'Your report fills in after your first block. Start with 15 minutes; it counts.'));
    return;
  }

  const figure = (name, value, cls) => h('dl', { class: cls }, h('dt', {}, name), h('dd', {}, value));
  const sections = [filters, h('div', { class: 'figures' },
    figure('Real focus', duration(t.focused), 'hero'),
    figure('Share of desk time focused', `${Math.round(t.score * 100)}%`),
    figure('Longest unbroken stretch', duration(t.bestStreak)),
    figure('Drifts per hour', (t.distractions / Math.max(t.seat / 3600, 0.25)).toFixed(1)),
    figure('Blocks', String(t.blocks)))];

  const facts = insights(blocks);
  if (facts.length) sections.push(h('ul', { class: 'facts' }, facts.map((f) => h('li', {}, f))));

  // One day as a strip: today, or the latest day in the range that has blocks.
  const lastDay = dayKey(Math.max(...blocks.map((b) => b.start)));
  const dayBlocks = blocks.filter((b) => dayKey(b.start) === lastDay).map((b) => ({ ...b,
    tip: `${clockTime(b.start)} to ${clockTime(b.end)}\n${nameOf(b.subjectId)}${b.topic ? `: ${b.topic}` : ''}\n${duration(b.focusedSec)} focused, ${duration(b.awaySec)} distracted` }));
  const used = ['screen', 'book', 'timer', 'distracted', 'break'].filter((k) => dayBlocks.some((b) => b.segments.some((s) => stateGroup(s[2]) === k)));
  sections.push(h('section', { class: 'chart' }, h('h2', {}, lastDay === dayKey(Date.now()) ? 'Your day so far' : `Your day on ${dayName(lastDay, { weekday: 'long', day: 'numeric', month: 'long' })}`),
    legend(used), dayTimeline(width, dayBlocks),
    asTable(['Block', 'Laptop', 'Book', 'Distracted', 'Washroom'], dayBlocks.map((b) => [`${clockTime(b.start)} ${nameOf(b.subjectId)}`,
      duration(b.time.screen || 0), duration(b.time.book || 0), duration(b.awaySec), duration(b.time.washroom || 0)]))));

  if (days.length > 1) {
    const rows = byDay(blocks, days);
    const present = doc.subjects.filter((s) => rows.some((r) => r.parts[s.id]));
    sections.push(h('section', { class: 'chart' }, h('h2', {}, 'Real focus each day'),
      present.length > 1 ? h('div', { class: 'legend' }, present.map((s) => h('span', {}, h('i', { style: `background:${color(s)}` }), s.name))) : null,
      columns(width, rows.map((r) => ({
        name: dayName(r.day, days.length > 7 ? { day: 'numeric', month: 'short' } : undefined), total: r.total,
        parts: present.map((s) => ({ value: r.parts[s.id] || 0, color: color(s) })),
        tip: [dayName(r.day, { weekday: 'long', day: 'numeric', month: 'short' }), r.total ? `${duration(r.total)} in total` : 'No study recorded',
          ...(present.length > 1 ? present.filter((s) => r.parts[s.id]).map((s) => `${s.name}: ${duration(r.parts[s.id])}`) : [])].join('\n'),
      })), { label: 'Focused time per day' }),
      asTable(['Day', ...present.map((s) => s.name), 'Total'], rows.filter((r) => r.total).map((r) => [dayName(r.day, { weekday: 'short', day: 'numeric', month: 'short' }), ...present.map((s) => duration(r.parts[s.id] || 0)), duration(r.total)]))));
  }

  const hours = byHour(blocks);
  const active = hours.filter((x) => x.focused + x.away > 0).map((x) => x.hour);
  const shown = hours.slice(Math.min(...active), Math.max(...active) + 1);
  const lost = byCause(blocks).map((c) => ({ value: c.sec, name: { phone: 'Phone', youtube: 'YouTube', sleepy: 'Eyes closing', unknown: 'Looked away or left' }[c.cause] ?? causes[c.cause] ?? c.cause }));
  sections.push(h('div', { class: 'pair' },
    h('section', { class: 'chart' }, h('h2', {}, 'Focus by time of day'),
      columns(half, shown.map((x) => ({ name: `${x.hour}:00`, total: x.focused, parts: [{ value: x.focused, color: 'var(--s1)' }],
        tip: `${x.hour}:00 to ${x.hour + 1}:00\n${duration(x.focused)} focused\n${duration(x.away)} distracted` })), { label: 'Focused time in each hour of the day' }),
      asTable(['Hour', 'Focused', 'Distracted'], shown.map((x) => [`${x.hour}:00`, duration(x.focused), duration(x.away)]))),
    h('section', { class: 'chart' }, h('h2', {}, 'What pulled you away'),
      lost.length ? bars(half, lost) : h('p', {}, 'Nothing. You did not drift at all.'))));

  const list = doc.subjects.filter((s) => (!view.subjectId || s.id === view.subjectId) && (!s.archived || blocks.some((b) => b.subjectId === s.id)));
  const today = select(doc.blocks, { days: lastDays(1) });
  sections.push(h('section', { class: 'chart' }, h('h2', {}, 'Subjects'), h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Subject'), ['Real focus', 'Focused share', 'Today / daily goal', 'Exam'].map((x) => h('th', { class: 'n' }, x)))),
    h('tbody', {}, list.map((s) => {
      const own = totals(blocks.filter((b) => b.subjectId === s.id));
      const now = totals(today.filter((b) => b.subjectId === s.id)).focused;
      const left = s.exam ? daysUntil(s.exam) : null;
      return h('tr', {}, h('td', {}, h('i', { class: 'swatch', style: `background:${color(s)}` }), s.name),
        [duration(own.focused), own.score == null ? 'No blocks' : `${Math.round(own.score * 100)}%`, s.goalMin ? `${duration(now)} / ${duration(s.goalMin * 60)}` : duration(now),
          left == null ? 'Not set' : left < 0 ? 'Done' : left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : `${left} days`].map((c) => h('td', { class: 'n' }, c)));
    }))))));

  const notes = blocks.filter((b) => b.recall).toReversed();
  if (notes.length) {
    sections.push(h('section', { class: 'chart' }, h('h2', {}, 'What you remembered'), h('p', {}, 'Read these the night before the exam. Gaps here are what to revise.'),
      h('ul', { class: 'notes' }, notes.map((b) => h('li', {}, h('small', {}, `${dayName(dayKey(b.start), { day: 'numeric', month: 'short' })}, ${nameOf(b.subjectId)}${b.topic ? `: ${b.topic}` : ''}`), h('p', {}, b.recall))))));
  }
  page.replaceChildren(...sections);
}
