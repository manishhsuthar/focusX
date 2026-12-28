// The characters you can study with. They share eyes, moods, clothes and physics (hoot.js), and differ in what is drawn here.
// Every drawing uses the same grid: the body fills 26-174 by 28-200, the eyes sit at (69, 84) and (131, 84).
import { svg } from './dom.js';

const path = (cls, d) => svg('path', { class: cls, d });
const ball = (cls, cx, cy, r) => svg('circle', { class: cls, cx, cy, r });
const oval = (cls, cx, cy, rx, ry, turn = 0) => svg('ellipse', { class: cls, cx, cy, rx, ry, transform: turn ? `rotate(${turn} ${cx} ${cy})` : null });
const box = (cls, x, y, width, height, rx) => svg('rect', { class: cls, x, y, width, height, rx });
const both = (draw) => [draw(), svg('g', { transform: 'matrix(-1 0 0 1 200 0)' }, draw())];      // the same on the other side

const EGG = 'M100 28C150 28 174 72 174 122C174 174 142 200 100 200C58 200 26 174 26 122C26 72 50 28 100 28Z';
const BEAK = 'M88 98q12 -9 24 0q-3 14 -12 20q-9 -6 -12 -20z';
const toes = () => path('beak-fill', 'M76 196h18v9h-18zM106 196h18v9h-18z');
const paws = (cls = 'paw') => both(() => oval(cls, 78, 198, 17, 8));
const lip = () => path('lip', 'M100 113q-2 10 -13 8M100 113q2 10 13 8');
const whiskers = () => both(() => path('whisker', 'M30 109l-27 -5M31 117l-28 5'));

/** back: behind the body. face: on the body, under the eyes. nose: on top of the mouth. lid: eyelids, if not the colour of the body. */
export const FRIENDS = {
  owl: {
    label: 'Owl', name: 'Hoot', call: 'Hoo!', fur: '#5468bd',
    back: () => [toes(), path('dark', 'M50 56L36 12L88 36zM150 56L164 12L112 36z')],
    nose: () => path('beak-fill', BEAK),
  },
  cat: {
    label: 'Cat', name: 'Miso', call: 'Meow!', fur: '#e8a04f',
    back: () => [path('tail', 'M160 184C204 186 212 146 192 120'), paws(), both(() => [path('fur', 'M33 74L34 8Q36 2 42 6L92 36z'), path('inner', 'M44 50L43 22L72 38z')])],
    face: () => [path('stripe', 'M100 33v17M85 36l4 14M115 36l-4 14'), whiskers(), lip()],
    nose: () => path('pink-fill', 'M91 101q9 -4 18 0q-1 9 -9 12q-8 -3 -9 -12z'),
  },
  dog: {
    label: 'Dog', name: 'Biscuit', call: 'Woof!', fur: '#c79460',
    back: () => [path('tail', 'M166 178C188 176 196 158 190 140'), paws()],
    face: () => [svg('circle', { class: 'patch', cx: 131, cy: 82, r: 39 }), both(() => path('dark', 'M58 38C20 34 -2 72 10 118C14 130 32 124 36 104C40 84 44 66 58 38z')), oval('cream', 100, 113, 27, 17), lip()],
    nose: () => path('ink', 'M87 101q13 -8 26 0q0 11 -13 14q-13 -3 -13 -14z'),
  },
  fox: {
    label: 'Fox', name: 'Rusty', call: 'Yip!', fur: '#e0703a',
    back: () => [path('dark', 'M150 188C214 196 222 142 196 104C192 130 172 146 150 150z'), path('cream', 'M196 104C214 128 212 154 196 168C200 148 190 138 184 132C190 124 194 114 196 104z'), paws('ink'),
      both(() => [path('fur', 'M31 76L28 4Q30 -2 36 2L94 36z'), path('ink', 'M28 4Q30 -2 36 2L51 12L29 30z'), path('inner', 'M42 54L40 26L70 40z')])],
    face: () => [both(() => path('cream', 'M27 108C44 98 60 116 100 122L100 136C70 128 50 134 42 156C30 144 25 126 27 108z')), lip()],
    nose: () => path('ink', 'M90 102q10 -6 20 0q0 9 -10 12q-10 -3 -10 -12z'),
  },
  panda: {
    label: 'Panda', name: 'Bao', call: 'Munch!', fur: '#f3f4f8', dark: '#363c50', lid: '#363c50',
    back: () => [paws('dark'), both(() => ball('dark', 44, 38, 22))],
    face: () => [both(() => oval('dark', 64, 90, 35, 41, 24)), lip()],
    nose: () => path('ink', 'M90 102q10 -6 20 0q0 9 -10 12q-10 -3 -10 -12z'),
  },
  bunny: {
    label: 'Bunny', name: 'Clover', call: 'Boing!', fur: '#c4b5d6',
    back: () => [ball('cream', 178, 176, 17), paws(), path('fur', 'M56 62C36 26 34 -12 53 -12C74 -12 88 20 88 46z'), path('inner', 'M61 44C50 20 47 0 54 0C64 0 74 22 77 40z'),
      path('fur', 'M112 46C112 14 130 -10 150 -10C178 -10 196 18 190 48C188 58 178 56 174 46C168 28 160 22 154 26C146 32 146 48 144 62z'), path('inner', 'M124 40C126 18 138 2 150 2C160 2 168 8 172 16C156 10 140 18 136 44z')],
    face: () => [whiskers(), lip()],
    nose: () => path('pink-fill', 'M91 101q9 -4 18 0q-1 9 -9 12q-8 -3 -9 -12z'),
  },
  penguin: {
    label: 'Penguin', name: 'Pip', call: 'Honk!', fur: '#33415f',
    back: () => [both(() => oval('beak-fill', 78, 199, 19, 8)), path('fur', 'M88 34q-6 -20 12 -26q-3 9 4 12q4 -8 12 -6q-6 8 -2 20z')],
    face: () => path('cream', 'M100 50C116 34 164 44 164 92C164 118 150 122 146 140C140 124 60 124 54 140C50 122 36 118 36 92C36 44 84 34 100 50z'),
    nose: () => path('beak-fill', 'M82 102q18 -10 36 0q-6 12 -18 15q-12 -3 -18 -15z'), lid: '#c9d3e6',
  },
  robot: {
    label: 'Robot', name: 'Bolt', call: 'Beep!', fur: '#8ea4bd',
    body: 'M62 30h76a36 36 0 0 1 36 36v98a36 36 0 0 1 -36 36h-76a36 36 0 0 1 -36 -36v-98a36 36 0 0 1 36 -36z',
    back: () => [svg('g', { class: 'antenna' }, path('wire', 'M100 34V6'), ball('lamp', 100, 0, 9)), both(() => [box('ink', 74, 192, 24, 14, 4), box('dark', 14, 72, 18, 30, 6)])],
    face: () => [box('dark', 34, 48, 132, 72, 26), both(() => ball('rivet', 42, 186, 3.5))],
    nose: () => path('grille', 'M88 106h24M91 112h18'),
  },
};

export const body = (kind) => path('body', FRIENDS[kind].body ?? EGG);

/** Your friend as saved, with anything missing or unknown put back to normal. */
export function friendFrom(saved) {
  const kind = Object.hasOwn(FRIENDS, saved?.kind) ? saved.kind : 'owl';
  return { kind, name: cleanName(saved?.name) || FRIENDS[kind].name, size: ['small', 'big'].includes(saved?.size) ? saved.size : 'normal' };
}

export const LONGEST_NAME = 16;
export const cleanName = (name) => (typeof name === 'string' ? [...name.replace(/\s+/g, ' ').trim()].slice(0, LONGEST_NAME).join('').trim() : '');

/** One change to your friend. A name you did not choose yourself follows the character. */
export function changeFriend(friend, change) {
  const own = friend.name !== FRIENDS[friend.kind].name;
  return friendFrom({ ...friend, ...(change.kind && !own ? { name: '' } : {}), ...change });
}
