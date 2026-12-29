// Hoot, or whoever you chose to study with. This file draws moods and clothes, friends.js the characters.
// reactions.js and app.js decide the mood, looks.js what he wears.
import { h, showTime, svg } from './dom.js';
import { FRIENDS, body } from './friends.js';
import { COLOURS } from './looks.js';

const SAY = {
  thumbs: ['Good job!', 'You got this!', 'Yes! Keep going.'], victory: ['Exam, we are coming!', 'Winning!'], love: ['Love it!'], wave: ['Hi!', 'Hello there!'],
  comfort: ['Hard one? Small steps.', 'It gets easier. One line at a time.'], yawn: ['Sleepy? Drink some water.'], point: ['Up there? Your work is down here.'],
  bump: ['Boom!'], surprise: ['What happened?!'], smile: ['Nice smile!', 'That is better!'], wink: ['Our secret.'], enough: ['Play later. Study now!'],
  landed: ['Wheee! Again!', 'I can fly!', 'Ten out of ten!'], dizzy: ['The room is spinning…', 'Too fast! So dizzy…'], quake: ['Earthquake!', 'Hold on tight!', 'Careful with the laptop!'],
  dance: ['I love this song!', 'Oh, this beat!', 'Turn it up!', 'My feet cannot stop!'],
  alarm: ['Hey! Look back!'], phone: ['Phone away!'], search: ['Where did you go?'], worry: ['Wake up! Stand and stretch.'],
};
const FINGER = 9;
const SONGS = 5 * 60_000;       // he talks about the music at most this often

/** A mitten hand. fingers: [x offset, angle, length] */
function hand(name, fingers) {
  return svg('g', { class: `hand ${name}` }, fingers.map(([x, angle, length]) => svg('rect', {
    x: x - FINGER / 2, y: -length, width: FINGER, height: length + 6, rx: FINGER / 2, transform: `rotate(${angle} ${x} 0)`,
  })), svg('rect', { x: -15, y: -4, width: 30, height: 25, rx: 10 }));
}

/** One thing from the wardrobe. dress() shows the ones he is wearing. */
const wear = (slot, item, ...parts) => svg('g', { class: `wear ${item}`, 'data-wear': `${slot}:${item}`, display: 'none' }, ...parts);
const path = (cls, d) => svg('path', { class: cls, d });
const ball = (cls, cx, cy, r) => svg('circle', { class: cls, cx, cy, r });
const bar = (cls, x, y, width, height, rx) => svg('rect', { class: cls, x, y, width, height, rx });
const loose = (x, y, ...parts) => svg('g', { class: 'loose', style: `transform-origin:${x}px ${y}px` }, parts);     // swings when he moves

const SCARF = 'M27 113C60 135 140 135 173 113L175 131C142 155 58 155 25 131Z';

const clothes = {
  neck: () => [
    wear('neck', 'scarf', loose(134, 140, path('red', 'M122 138h26l5 47h-29z'), path('fringe', 'M127 185v8M134 185v8M141 185v8M148 185v8')), path('red', SCARF), path('fold', 'M40 128C70 144 130 144 160 128')),
    wear('neck', 'striped', loose(134, 140, path('teal', 'M122 138h26l5 47h-29z'), path('cream', 'M123 150h27l1 9h-28zM124 168h28l1 9h-29z')), path('teal', SCARF),
      path('cream', 'M46 123l12 5l-3 17l-12 -5zM80 131l14 1v18l-15 -1zM118 131l14 -2l3 18l-15 2zM152 124l11 -6l5 17l-12 6z')),
    wear('neck', 'bow', path('red', 'M100 134L68 119v31zM100 134L132 119v31z'), bar('fold-fill', 92, 126, 16, 16, 5)),
  ],
  eyes: () => [
    wear('eyes', 'round', ball('frame', 69, 84, 30), ball('frame', 131, 84, 30), path('frame', 'M39 80L29 76M161 80L171 76')),
    wear('eyes', 'square', bar('frame', 39, 57, 58, 54, 12), bar('frame', 103, 57, 58, 54, 12), path('frame', 'M97 80h6M39 78L29 75M161 78L171 75')),
    wear('eyes', 'sun', path('lens', 'M36 62h61v22q0 26 -29 26t-32 -28zM103 62h61v20q-3 28 -32 28t-29 -26z'), path('glint', 'M48 70l-5 16M58 70l-8 25M115 70l-5 16M125 70l-8 25'), path('frame', 'M30 63h140')),
  ],
  head: () => [
    wear('head', 'cap', path('amber', 'M46 52C46 14 76 -2 100 -2C124 -2 154 14 154 52Z'), path('amber-dark', 'M92 44C130 36 184 40 198 55C176 63 130 60 92 56Z'), ball('amber-dark', 100, -3, 5), path('seam', 'M100 -2C84 10 78 28 78 50M100 -2C116 10 122 24 122 40')),
    wear('head', 'beanie', ball('cream', 100, -11, 11), path('teal', 'M48 46C48 8 76 -8 100 -8C124 -8 152 8 152 46Z'), bar('teal-dark', 42, 35, 116, 19, 9.5), path('seam', 'M60 38v13M76 38v13M92 38v13M108 38v13M124 38v13M140 38v13')),
    wear('head', 'grad', path('night-dark', 'M60 16v26q40 17 80 0v-26l-40 14z'), path('night', 'M100 -16L176 9L100 33L24 9Z'), ball('gold', 100, 8, 4), path('cord', 'M100 8L162 13'), loose(162, 13, path('cord', 'M162 13v24'), path('gold', 'M157 36h10l3 17h-16z'))),
    wear('head', 'headphones', path('band', 'M27 88C16 6 184 6 173 88'), bar('red', 13, 68, 24, 44, 11), bar('red', 163, 68, 24, 44, 11)),
    wear('head', 'crown', path('gold', 'M58 45L50 -2L78 20L100 -14L122 20L150 -2L142 45Q100 56 58 45Z'), ball('ruby', 100, 32, 6), ball('jade', 76, 32, 4), ball('jade', 124, 32, 4), ball('ruby', 50, -2, 4.5), ball('ruby', 100, -14, 4.5), ball('ruby', 150, -2, 4.5)),
    wear('head', 'santa', path('red', 'M47 46C52 6 84 -20 120 -18C142 -17 158 -6 160 10C156 20 153 34 153 46Z'), loose(156, 2, path('red', 'M138 -10C160 -10 176 6 178 26L166 30C162 14 152 6 138 8Z'), ball('cream', 172, 33, 11)), bar('cream', 38, 36, 124, 20, 10)),
    wear('head', 'party', path('party', 'M100 -28L134 42Q100 53 66 42Z'), path('cream', 'M88 -3l19 -10l6 12l-31 17zM74 26l49 -26l6 12l-48 26z'), ball('gold', 100, -28, 9)),
    wear('head', 'nightcap', path('sleepy', 'M47 46C52 6 84 -20 120 -18C142 -17 158 -6 160 10C156 20 153 34 153 46Z'), loose(156, 2, path('sleepy', 'M138 -10C160 -10 176 6 178 26L166 30C162 14 152 6 138 8Z'), ball('gold', 172, 33, 9)),
      path('gold', 'M84 6l2.5 5l5.5 .8l-4 3.9l1 5.5l-5 -2.6l-5 2.6l1 -5.5l-4 -3.9l5.5 -.8zM118 18l2 4l4.5 .7l-3.2 3.1l.8 4.5l-4.1 -2.1l-4.1 2.1l.8 -4.5l-3.2 -3.1l4.5 -.7z'), bar('cream', 38, 36, 124, 20, 10)),
  ],
  sky: () => [
    wear('sky', 'morning', ball('sun', 6, 12, 9), path('rays', 'M6 -4v-5M6 28v5M-10 12h-3M22 12h5M-5 1l-3 -3M17 23l3 3M17 1l3 -3M-5 23l-3 3')),
    wear('sky', 'evening', path('dusk', 'M-7 18a13 13 0 0 1 26 0z'), path('rays dusk-line', 'M-13 23h38M-7 29h26M6 -2v-5M-10 6l-3 -3M22 6l3 -3')),
    wear('sky', 'night', path('moon', 'M13 -5a14 14 0 1 0 8 23a12 12 0 0 1 -8 -23z'), ball('sun', 25, 2, 2), ball('sun', 32, -7, 1.5)),
  ],
};

/** Puts a look from looks.js on the drawing inside el. */
export function dress(el, look) {
  const kind = look.kind ?? 'owl';
  if (el.querySelector('svg').dataset.kind !== kind) el.querySelector('svg').replaceWith(draw(kind));
  const { fur, dark, lid } = FRIENDS[kind];
  const own = look.colour.match(/^hue-(\d+)$/);
  const paint = { fur: own ? `oklch(0.63 0.13 ${own[1]})` : COLOURS[look.colour] ?? fur, 'fur-dark': dark, lid };
  for (const [name, value] of Object.entries(paint)) if (value) el.style.setProperty(`--${name}`, value); else el.style.removeProperty(`--${name}`);
  el.dataset.colour = look.colour;
  el.dataset.size = look.size ?? 'normal';
  el.classList.toggle('hatted', !['none', 'headphones'].includes(look.head));
  for (const part of el.querySelectorAll('[data-wear]')) {
    const [slot, item] = part.dataset.wear.split(':');
    part.setAttribute('display', look[slot] === item ? 'inline' : 'none');
  }
}

const parts = (list) => [list].flat(3).filter(Boolean);

/** Dizzy eyes: three turns from the middle outwards. */
const spiral = (x, y) => `M${Array.from({ length: 40 }, (_, i) => `${(x + Math.cos(i / 2.1) * i * 0.62).toFixed(1)} ${(y + Math.sin(i / 2.1) * i * 0.62).toFixed(1)}`).join('L')}`;

let drawn = 0;

export function draw(kind = 'owl') {
  const { back, face, nose } = FRIENDS[kind];
  const id = `eye${drawn++}`;      // several drawings can be on one page
  // The lid is a sheet that slides down inside the eye, so a closed eye is fully closed.
  const eye = (x, side) => svg('g', { class: `eye ${side}` },
    svg('clipPath', { id: `${id}-${side}` }, svg('circle', { cx: x, cy: 84, r: 29.5 })),
    svg('g', { 'clip-path': `url(#${id}-${side})` },
      svg('circle', { cx: x, cy: 84, r: 29, class: 'white' }),
      svg('g', { class: 'pupil' }, svg('circle', { cx: x, cy: 84, r: 14, class: 'ink' }), svg('circle', { cx: x + 5, cy: 78, r: 4.5, class: 'white' })),
      svg('path', { class: 'spiral', d: spiral(x, 84), style: `transform-origin:${x}px 84px` }),
      svg('rect', { class: 'lid', x: x - 31, y: 53, width: 62, height: 62 })),
    svg('path', { class: 'joy', d: `M${x - 16} 90q16 -20 32 0` }),
    svg('path', { class: 'shut', d: `M${x - 17} 84q17 15 34 0` }));
  const wing = (side, d) => svg('path', { class: `wing ${side}`, d });
  return svg('svg', { viewBox: '-14 -12 238 232', 'aria-hidden': 'true', 'data-kind': kind },
    clothes.sky(), wear('snow', 'on', [[2, 0], [38, 1.7], [82, 3.1], [124, 0.8], [166, 2.4], [206, 1.2]].map(([x, wait]) => svg('circle', { class: 'flake', cx: x, cy: 0, r: 4, style: `animation-delay:-${wait}s` }))),
    svg('g', { class: 'bird' },
      parts(back()), body(kind),
      svg('path', { class: 'page', d: 'M100 112C130 112 146 130 146 152C146 178 126 192 100 192C74 192 54 178 54 152C54 130 70 112 100 112Z' }),
      svg('path', { class: 'rules', d: 'M60 140h81M57 155h86M61 170h78' }), svg('path', { class: 'margin-rule', d: 'M74 121v62' }),
      parts(face?.()), clothes.neck(), eye(69, 'left'), eye(131, 'right'), clothes.eyes(), clothes.head(),
      svg('path', { class: 'brow left', d: 'M46 52L88 58' }), svg('path', { class: 'brow right', d: 'M154 52L112 58' }),
      svg('ellipse', { class: 'cheek', cx: 44, cy: 114, rx: 10, ry: 6 }), svg('ellipse', { class: 'cheek', cx: 156, cy: 114, rx: 10, ry: 6 }),
      svg('path', { class: 'mouth', d: 'M90 108h20q0 24 -10 24t-10 -24z' }),
      parts(nose()),
      svg('path', { class: 'grin', d: 'M82 121q18 15 36 0' }), svg('path', { class: 'woozy', d: 'M79 125q7 -9 14 0t14 0t14 0' }),
      svg('g', { class: 'prop book' }, svg('path', { class: 'cover', d: 'M46 140h108v46q-32 -4 -54 8q-22 -12 -54 -8z' }), svg('path', { class: 'leaf', d: 'M52 137q26 -6 48 7v40q-22 -13 -48 -7zM148 137q-26 -6 -48 7v40q22 -13 48 -7z' })),
      svg('g', { class: 'prop cup' }, svg('path', { class: 'cover', d: 'M82 152h36v30q0 8 -8 8h-20q-8 0 -8 -8zM118 158h7q8 0 8 9t-8 9h-7v-5h5q4 0 4 -4t-4 -4h-5z' }), svg('path', { class: 'steam', d: 'M92 146q-5 -6 0 -12M106 146q-5 -6 0 -12' })),
      wing('left', 'M36 98C16 112 10 146 24 172C38 162 46 128 36 98Z'), wing('right', 'M164 98C184 112 190 146 176 172C162 162 154 128 164 98Z')),
    svg('g', { class: 'hands', transform: 'translate(194 66) scale(1.3)' },
      hand('thumbs', [[-8, -4, 22]]), hand('victory', [[-6, -14, 27], [6, 14, 27]]), hand('point', [[-3, 0, 28]]), hand('bump', []),
      hand('wave', [[-10, -14, 22], [-3, -4, 26], [4, 5, 25], [11, 16, 20]]), hand('love', [[-9, -8, 25], [10, 12, 22]])),
    svg('path', { class: 'heart', d: 'M186 50c-14 -12 -22 -20 -14 -29c6 -6 12 -2 14 3c2 -5 8 -9 14 -3c8 9 0 17 -14 29z' }),
    svg('g', { class: 'zzz' }, svg('text', { x: 168, y: 34 }, 'z'), svg('text', { x: 184, y: 18 }, 'z')),
    svg('g', { class: 'notes' },
      svg('path', { class: 'tune one', d: 'M2 38V14l22 -5v24a6.5 5.5 0 1 1 -4 -5V16l-14 3v19a6.5 5.5 0 1 1 -4 -5z' }),
      svg('path', { class: 'tune two', d: 'M196 40V8h4q2 9 11 12q-2 7 -3 9q-2 -8 -8 -9v20a6.5 5.5 0 1 1 -4 -5z' })),
    svg('path', { class: 'drop', d: 'M170 40q9 13 0 18q-9 -5 0 -18z' }),
    svg('g', { class: 'sparks' }, [[8, 40], [30, 4], [172, 2], [204, 34], [208, 120], [-2, 118]].map(([x, y], i) => svg('path', { class: `s${i % 3}`, d: `M${x} ${y - 9}l3 6l6 3l-6 3l-3 6l-3 -6l-6 -3l6 -3z` }))));
}

export class Hoot {
  constructor({ onPoke }) {
    this.bubble = h('p', { class: 'say', role: 'status', hidden: true });
    this.eyeNote = h('small', { class: 'cam-note', hidden: true }, 'Camera on');
    this.button = h('button', { class: 'owl', type: 'button', onclick: onPoke }, draw());
    this.popButton = h('button', { class: 'pop quiet', type: 'button', 'data-icon': 'pop', onclick: () => this.popOut() }, 'Pop out');
    this.popButton.hidden = !('documentPictureInPicture' in window);
    this.time = h('strong', { class: 'pop-time' });
    this.el = h('aside', { class: 'hoot', 'aria-label': 'Your study friend' }, this.bubble, this.button, this.time, h('div', { class: 'under' }, this.eyeNote, this.popButton));
    this.name = 'Hoot';
    this.turn = {};
    this.base = null;
    this.groove = '';
    this.sang = 0;
    this.set('sleep');
    document.body.append(this.el);
  }

  #show(mood) { if (this.el.dataset.mood !== mood) this.el.dataset.mood = mood; }

  /** What he does when nothing special happens. Music gets him up, even from sleep. */
  get #resting() { return this.groove === 'dance' && ['sleep', 'calm', 'rest', 'wait'].includes(this.base) ? 'dance' : this.base; }

  /** Music plays: 'dance' with everything he has, or 'nod' so he does not disturb you. '' when it is over. */
  dance(groove) {
    if (groove === this.groove) return;
    this.groove = groove;
    this.el.toggleAttribute('data-nod', groove === 'nod');
    if (!this.timer) this.#show(this.#resting);
    if (groove !== 'dance' || Date.now() - this.sang < SONGS) return;
    this.sang = Date.now();
    this.greet(this.#line('dance'), 5000);
  }

  say(text, icon = '') {
    this.bubble.textContent = text;
    if (icon) this.bubble.dataset.icon = icon; else delete this.bubble.dataset.icon;
    this.bubble.hidden = !text;
  }

  #line(mood) {
    const lines = SAY[mood];
    if (!lines) return '';
    this.turn[mood] = ((this.turn[mood] ?? -1) + 1) % lines.length;
    return lines[this.turn[mood]];
  }

  /** The lasting mood. Loud ones interrupt a reaction. */
  set(mood) {
    if (mood === this.base) return;
    this.base = mood;
    const loud = ['alarm', 'phone', 'search', 'worry', 'party'].includes(mood);
    if (this.timer && !loud) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.#show(this.#resting);
    this.say(this.#line(mood));
  }

  /** A short answer to something you did. */
  react(name, { quiet = false } = {}) {
    clearTimeout(this.timer);
    this.#show(name);
    this.say(quiet && ['smile', 'wink'].includes(name) ? '' : this.#line(name));
    this.timer = setTimeout(() => {
      this.timer = null;
      this.#show(this.#resting);
      this.say(this.#line(this.base));
    }, name === 'enough' ? 4500 : 2600);
  }

  /** A remark about something you hold. */
  notice(text, icon) {
    clearTimeout(this.timer);
    this.#show('curious');
    this.say(text, icon);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.#show(this.#resting);
      this.say(this.#line(this.base));
    }, 5500);
  }

  /** Eyes follow you. x and y are where your face is in the camera picture, 0 to 1. */
  look(x = 0.5, y = 0.5) {
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    this.el.style.setProperty('--dx', `${(clamp((0.5 - x) * 2.6) * 12).toFixed(1)}px`);   // the camera sees you mirrored
    this.el.style.setProperty('--dy', `${(clamp((y - 0.5) * 2.6) * 9).toFixed(1)}px`);
  }

  /** Everything another window needs to show the same friend. */
  get state() {
    const { style, dataset, hidden } = this.el;
    return { mood: dataset.mood, nod: this.groove === 'nod', say: this.bubble.hidden ? '' : this.bubble.textContent, icon: this.bubble.dataset.icon ?? '', dx: style.getPropertyValue('--dx'), dy: style.getPropertyValue('--dy'), hidden, look: this.wearing };
  }

  dress(look) {
    if (JSON.stringify(look) === JSON.stringify(this.wearing)) return;
    this.wearing = look;
    dress(this.el, look);
  }

  meet(name) {
    if (name === this.name) return;
    this.name = name;
    this.watching(!this.eyeNote.hidden);
  }

  /** Says something for a while, unless he is busy reacting. */
  greet(text, ms = 12_000) {
    if (this.timer) return;
    this.say(text);
    setTimeout(() => { if (this.bubble.textContent === text) this.say(''); }, ms);
  }

  watching(on) {
    this.eyeNote.hidden = !on;
    this.button.setAttribute('aria-label', on ? `Let ${this.name} sleep and turn the camera off` : `Wake ${this.name} and turn the camera on`);
  }

  clock(text, alarm) {
    showTime(this.time, text);
    this.pop?.document.body.classList.toggle('alarm', alarm);
  }

  /** A small window of its own, so Hoot stays in sight while another tab or app is open. */
  async popOut() {
    if (this.pop) return this.pop.close();
    this.pop = await documentPictureInPicture.requestWindow({ width: 230, height: 300 });
    const doc = this.pop.document;
    doc.head.append(...['style.css', 'icons.css', 'hoot.css'].map((file) => h('link', { rel: 'stylesheet', href: new URL(file, location.href).href })));
    doc.title = this.name;
    Object.assign(doc.documentElement.dataset, document.documentElement.dataset);
    doc.body.className = 'popped';
    doc.body.append(this.el);
    this.popButton.textContent = 'Put back';
    this.pop.addEventListener('pagehide', () => {
      this.pop = null;
      this.popButton.textContent = 'Pop out';
      document.body.append(this.el);
    });
  }
}
