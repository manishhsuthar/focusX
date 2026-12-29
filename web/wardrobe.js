// Your study friend's wardrobe, the row of characters to choose from, and the first thing a new user sees.
// Used in the floating panel and in the full window.
import { choices, h } from './dom.js';
import { FRIENDS, LONGEST_NAME } from './friends.js';
import { draw, dress } from './hoot.js';
import { COLOURS, WARDROBE } from './looks.js';

const BARE = { colour: 'natural', head: 'none', eyes: 'none', neck: 'none', sky: 'none', snow: 'none' };
const SIZES = { small: 'Small', normal: 'Normal', big: 'Big' };

function shelf(name, items, value, pick, ...more) {
  const box = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': name });
  const set = (v) => choices(box, items, v, pick);
  set(value);
  return { el: h('div', { class: 'shelf' }, h('p', { class: 'soft' }, name), box, ...more), set };
}

/** Characters and a name. change({ kind }) or change({ name }) is called at once; set() shows what became of it. */
export function friendPicker(friend, change) {
  const cards = Object.entries(FRIENDS).map(([kind, { label }]) => {
    const art = h('div', { class: 'hoot' }, draw(kind));
    dress(art, { ...BARE, kind });
    return { value: kind, label: art, note: label };
  });
  const row = h('div', { class: 'chips friends', role: 'radiogroup', 'aria-label': 'Character' });
  const name = h('input', { maxLength: LONGEST_NAME, autocomplete: 'off', spellcheck: false, oninput: () => change({ name: name.value }) });
  let shown = null;
  const mark = (kind) => { shown = kind; for (const { value, label } of cards) label.dataset.mood = value === kind ? 'smile' : 'calm'; };
  const set = (next) => {
    if (document.activeElement !== name) name.value = next.name;
    if (next.kind === shown) return;
    mark(next.kind);
    choices(row, cards, next.kind, (kind) => { mark(kind); change({ kind }); });
  };
  set(friend);
  name.addEventListener('blur', () => { if (!name.value.trim()) change({ name: '' }); });
  return { cards: row, name: h('label', { class: 'field' }, 'Your friend’s name', name), set };
}

export const yourName = (you, callMe) => h('label', { class: 'field' }, 'Your own name (optional)',
  h('input', { value: you, maxLength: LONGEST_NAME, autocomplete: 'off', oninput: (e) => callMe(e.target.value) }));

/** The first start: who will study with you? done(true or false) also says if focusX may start with the computer. */
export function welcome({ friend, you, befriend, callMe, canStart, done }) {
  const picker = friendPicker(friend, befriend);
  const early = h('input', { type: 'checkbox', checked: true });
  return {
    nodes: [h('h1', {}, 'Welcome! Who will ', h('mark', {}, 'study'), ' with you?'),
      h('p', { class: 'soft' }, 'Your friend stays on the screen, notices when you drift away and helps you come back.'),
      picker.cards, h('form', { class: 'hello', onsubmit: (e) => { e.preventDefault(); done(early.checked); } }, picker.name, yourName(you, callMe),
        h('div', { class: 'go' }, canStart ? h('label', { class: 'tick' }, early, 'Appear when I turn on my computer') : null, h('button', { class: 'main', 'data-icon': 'go' }, 'Let’s go'))),
      h('p', { class: 'soft' }, 'You can change all of this later, and add hats, glasses and scarves. Everything stays on this computer.')],
    set: picker.set,
  };
}

/** wear(slot, item) is called for every change, so it is put on at once. */
export function wardrobe(outfit, wear, { size, resize }) {
  const shelves = Object.entries(WARDROBE).map(([slot, { name, items }]) => {
    if (slot === 'colour') return colours(name, items, outfit.colour, (item) => wear(slot, item));
    return shelf(name, Object.entries(items).map(([value, label]) => ({ value, label })), outfit[slot], (item) => wear(slot, item)).el;
  });
  const sizes = shelf('Size', Object.entries(SIZES).map(([value, label]) => ({ value, label })), size, resize).el;
  return h('div', { class: 'wardrobe' }, shelves, sizes, h('i', { class: 'door left' }), h('i', { class: 'door right' }));
}

function colours(name, items, value, pick) {
  const mix = h('input', {
    type: 'range', class: 'hues', min: 0, max: 360, value: value.startsWith('hue-') ? value.slice(4) : 180, 'aria-label': 'Mix your own colour',
    oninput: () => { row.set(null); pick(`hue-${mix.value}`); },
  });
  const chips = Object.entries(items).map(([item, label]) => ({
    value: item, label: h('span', {}, COLOURS[item] && h('i', { class: 'swatch', style: `background:${COLOURS[item]}` }), label),
  }));
  const row = shelf(name, chips, value, pick, h('label', { class: 'mix' }, 'Or mix your own', mix));
  return row.el;
}
