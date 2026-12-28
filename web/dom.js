// Small helpers shared by the pages. Text always goes in as text, never as HTML.
export const $ = (id) => document.getElementById(id);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list' && !k.startsWith('aria')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

export function svg(tag, props = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

export const clockTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

export function duration(sec) {
  const m = Math.round(sec / 60);
  if (sec > 0 && m === 0) return `${Math.round(sec)} s`;
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

export function countdown(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Shows a time with every digit equally wide, so a running clock stands still. */
export function showTime(el, text) {
  if (el.textContent !== text) el.replaceChildren(...[...text].map((c) => (/\d/.test(c) ? h('b', { class: 'digit' }, c) : c)));
}

/** A row of buttons that behaves like radio buttons, arrow keys included. */
export function choices(box, options, value, onPick) {
  const buttons = options.map((o) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(o.value === value), tabIndex: o.value === value ? 0 : -1,
    onclick: () => { choices(box, options, o.value, onPick); box.querySelector('[aria-checked="true"]').focus(); onPick(o.value); },
  }, o.label, o.note && h('small', {}, o.note)));
  if (buttons.length && !options.some((o) => o.value === value)) buttons[0].tabIndex = 0;
  box.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const at = buttons.indexOf(document.activeElement);
    if (!step || at < 0) return;
    e.preventDefault();
    buttons[(at + step + buttons.length) % buttons.length].click();
  };
  box.replaceChildren(...buttons);
}

let tip;
/** Hover or keyboard focus shows text() beside the mark. */
export function withTip(el, text) {
  const show = (x, y) => {
    tip ??= document.body.appendChild(h('div', { class: 'tip', role: 'status' }));
    tip.hidden = false;
    tip.textContent = text;
    const r = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(6, Math.min(innerWidth - r.width - 6, x - r.width / 2))}px`;
    tip.style.top = `${y - r.height - 14 < 6 ? y + 18 : y - r.height - 14}px`;
  };
  const hide = () => { if (tip) tip.hidden = true; };
  el.addEventListener('pointermove', (e) => show(e.clientX, e.clientY));
  el.addEventListener('pointerleave', hide);
  el.addEventListener('focus', () => { const r = el.getBoundingClientRect(); show(r.x + r.width / 2, r.y); });
  el.addEventListener('blur', hide);
  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', text.replaceAll('\n', ', '));
  return el;
}

export const STATE = {
  screen: { name: 'Laptop', color: 'var(--s1)' },
  book: { name: 'Book', color: 'var(--s3)' },
  timer: { name: 'Timer only', color: 'var(--s1)' },
  distracted: { name: 'Distracted', color: 'var(--s2)' },
  break: { name: 'Washroom or paused', color: 'var(--neutral)' },
};
export const stateGroup = (s) => (s === 'screen' || s === 'book' || s === 'timer' ? s : s === 'washroom' || s === 'off' ? 'break' : 'distracted');

export function legend(keys) {
  return h('div', { class: 'legend' }, keys.map((k) => h('span', {}, h('i', { style: `background:${STATE[k].color}` }), STATE[k].name)));
}

/** The block drawn as a strip: solid where you worked, orange where you drifted. */
export function ribbon(box, segments, span, { legend: withLegend = false } = {}) {
  const w = Math.max(200, box.clientWidth || 640);
  const height = 22;
  const merged = [];
  for (const [from, to, s] of segments) {
    const group = stateGroup(s);
    const prev = merged.at(-1);
    if (prev && prev[2] === group) prev[1] = to; else merged.push([from, to, group]);
  }
  const x = (sec) => (sec / span) * w;
  const marks = merged.map(([from, to, g]) => svg('rect', {
    x: x(from), y: 0, width: Math.max(1, x(to) - x(from) - (x(to) - x(from) > 4 ? 1.5 : 0)), height, rx: 2, fill: STATE[g].color,
  }));
  const el = svg('svg', { viewBox: `0 0 ${w} ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('rect', { x: 0, y: 0, width: w, height, rx: 2, fill: 'var(--wash)' }), marks);
  const used = ['screen', 'book', 'timer', 'distracted', 'break'].filter((k) => merged.some((m) => m[2] === k));
  box.replaceChildren(el, ...(withLegend && used.length ? [legend(used)] : []));
}
