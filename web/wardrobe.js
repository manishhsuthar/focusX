// Hoot's wardrobe. Used in his panel and on the settings page.
import { choices, h } from './dom.js';
import { WARDROBE } from './looks.js';

/** pick(slot, item) is called for every change, so he can put it on at once. */
export function wardrobe(outfit, pick) {
  const shelves = Object.entries(WARDROBE).map(([slot, { name, items }]) => {
    const box = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': name });
    choices(box, Object.entries(items).map(([value, label]) => ({ value, label })), outfit[slot], (item) => pick(slot, item));
    return h('div', { class: 'shelf' }, h('p', { class: 'soft' }, name), box);
  });
  return h('div', { class: 'wardrobe' }, shelves, h('i', { class: 'door left' }), h('i', { class: 'door right' }));
}
