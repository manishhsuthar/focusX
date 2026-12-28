// Hoot, the owl who studies with you. This file only draws; reactions.js and app.js decide the mood.
import { h, svg } from './dom.js';

const SAY = {
  thumbs: ['Good job!', 'You got this!', 'Yes! Keep going.'], victory: ['Exam, we are coming!', 'Winning!'], love: ['Love it!'], wave: ['Hi!', 'Hello there!'],
  comfort: ['Hard one? Small steps.', 'It gets easier. One line at a time.'], yawn: ['Sleepy? Drink some water.'], point: ['Up there? Your work is down here.'],
  bump: ['Boom!'], surprise: ['What happened?!'], smile: ['Nice smile!', 'That is better!'], wink: ['Our secret.'], enough: ['Play later. Study now!'],
  alarm: ['Hey! Look back!'], phone: ['Phone away!'], search: ['Where did you go?'], worry: ['Wake up! Stand and stretch.'],
};
const FINGER = 9;

/** A mitten hand. fingers: [x offset, angle, length] */
function hand(name, fingers) {
  return svg('g', { class: `hand ${name}` }, fingers.map(([x, angle, length]) => svg('rect', {
    x: x - FINGER / 2, y: -length, width: FINGER, height: length + 6, rx: FINGER / 2, transform: `rotate(${angle} ${x} 0)`,
  })), svg('rect', { x: -15, y: -4, width: 30, height: 25, rx: 10 }));
}

export function draw() {
  // The lid is a sheet that slides down inside the eye, so a closed eye is fully closed.
  const eye = (x, side) => svg('g', { class: `eye ${side}` },
    svg('clipPath', { id: `hoot-eye-${side}` }, svg('circle', { cx: x, cy: 84, r: 29.5 })),
    svg('g', { 'clip-path': `url(#hoot-eye-${side})` },
      svg('circle', { cx: x, cy: 84, r: 29, class: 'white' }),
      svg('g', { class: 'pupil' }, svg('circle', { cx: x, cy: 84, r: 14, class: 'ink' }), svg('circle', { cx: x + 5, cy: 78, r: 4.5, class: 'white' })),
      svg('rect', { class: 'lid', x: x - 31, y: 53, width: 62, height: 62 })),
    svg('path', { class: 'joy', d: `M${x - 16} 90q16 -20 32 0` }),
    svg('path', { class: 'shut', d: `M${x - 17} 84q17 15 34 0` }));
  const wing = (side, d) => svg('path', { class: `wing ${side}`, d });
  return svg('svg', { viewBox: '-14 -12 238 232', 'aria-hidden': 'true' },
    svg('g', { class: 'bird' },
      svg('path', { class: 'beak-fill', d: 'M76 196h18v9h-18zM106 196h18v9h-18z' }),
      svg('path', { class: 'dark', d: 'M50 56L36 12L88 36zM150 56L164 12L112 36z' }),
      svg('path', { class: 'body', d: 'M100 28C150 28 174 72 174 122C174 174 142 200 100 200C58 200 26 174 26 122C26 72 50 28 100 28Z' }),
      svg('path', { class: 'page', d: 'M100 112C130 112 146 130 146 152C146 178 126 192 100 192C74 192 54 178 54 152C54 130 70 112 100 112Z' }),
      svg('path', { class: 'rules', d: 'M60 140h81M57 155h86M61 170h78' }), svg('path', { class: 'margin-rule', d: 'M74 121v62' }),
      eye(69, 'left'), eye(131, 'right'),
      svg('path', { class: 'brow left', d: 'M46 52L88 58' }), svg('path', { class: 'brow right', d: 'M154 52L112 58' }),
      svg('ellipse', { class: 'cheek', cx: 44, cy: 114, rx: 10, ry: 6 }), svg('ellipse', { class: 'cheek', cx: 156, cy: 114, rx: 10, ry: 6 }),
      svg('path', { class: 'mouth', d: 'M90 108h20q0 24 -10 24t-10 -24z' }),
      svg('path', { class: 'beak-fill', d: 'M88 98q12 -9 24 0q-3 14 -12 20q-9 -6 -12 -20z' }),
      svg('path', { class: 'grin', d: 'M82 121q18 15 36 0' }),
      svg('g', { class: 'prop book' }, svg('path', { class: 'cover', d: 'M46 140h108v46q-32 -4 -54 8q-22 -12 -54 -8z' }), svg('path', { class: 'leaf', d: 'M52 137q26 -6 48 7v40q-22 -13 -48 -7zM148 137q-26 -6 -48 7v40q22 -13 48 -7z' })),
      svg('g', { class: 'prop cup' }, svg('path', { class: 'cover', d: 'M82 152h36v30q0 8 -8 8h-20q-8 0 -8 -8zM118 158h7q8 0 8 9t-8 9h-7v-5h5q4 0 4 -4t-4 -4h-5z' }), svg('path', { class: 'steam', d: 'M92 146q-5 -6 0 -12M106 146q-5 -6 0 -12' })),
      wing('left', 'M36 98C16 112 10 146 24 172C38 162 46 128 36 98Z'), wing('right', 'M164 98C184 112 190 146 176 172C162 162 154 128 164 98Z')),
    svg('g', { class: 'hands', transform: 'translate(194 66) scale(1.3)' },
      hand('thumbs', [[-8, -4, 22]]), hand('victory', [[-6, -14, 27], [6, 14, 27]]), hand('point', [[-3, 0, 28]]), hand('bump', []),
      hand('wave', [[-10, -14, 22], [-3, -4, 26], [4, 5, 25], [11, 16, 20]]), hand('love', [[-9, -8, 25], [10, 12, 22]])),
    svg('path', { class: 'heart', d: 'M186 50c-14 -12 -22 -20 -14 -29c6 -6 12 -2 14 3c2 -5 8 -9 14 -3c8 9 0 17 -14 29z' }),
    svg('g', { class: 'zzz' }, svg('text', { x: 168, y: 34 }, 'z'), svg('text', { x: 184, y: 18 }, 'z')),
    svg('path', { class: 'drop', d: 'M170 40q9 13 0 18q-9 -5 0 -18z' }),
    svg('g', { class: 'sparks' }, [[8, 40], [30, 4], [172, 2], [204, 34], [208, 120], [-2, 118]].map(([x, y], i) => svg('path', { class: `s${i % 3}`, d: `M${x} ${y - 9}l3 6l6 3l-6 3l-3 6l-3 -6l-6 -3l6 -3z` }))));
}

export class Hoot {
  constructor({ onPoke }) {
    this.bubble = h('p', { class: 'say', role: 'status', hidden: true });
    this.eyeNote = h('small', { class: 'cam-note', hidden: true }, 'Camera on');
    this.button = h('button', { class: 'owl', type: 'button', onclick: onPoke }, draw());
    this.popButton = h('button', { class: 'pop quiet', type: 'button', onclick: () => this.popOut() }, 'Pop out');
    this.popButton.hidden = !('documentPictureInPicture' in window);
    this.time = h('strong', { class: 'pop-time' });
    this.el = h('aside', { class: 'hoot', 'aria-label': 'Hoot, your study owl' }, this.bubble, this.button, this.time, h('div', { class: 'under' }, this.eyeNote, this.popButton));
    this.turn = {};
    this.base = null;
    this.set('sleep');
    document.body.append(this.el);
  }

  #show(mood) { if (this.el.dataset.mood !== mood) this.el.dataset.mood = mood; }

  say(text) {
    this.bubble.textContent = text;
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
    this.#show(mood);
    this.say(this.#line(mood));
  }

  /** A short answer to something you did. */
  react(name, { quiet = false } = {}) {
    clearTimeout(this.timer);
    this.#show(name);
    this.say(quiet && ['smile', 'wink'].includes(name) ? '' : this.#line(name));
    this.timer = setTimeout(() => {
      this.timer = null;
      this.#show(this.base);
      this.say(this.#line(this.base));
    }, name === 'enough' ? 4500 : 2600);
  }

  /** Eyes follow you. x and y are where your face is in the camera picture, 0 to 1. */
  look(x = 0.5, y = 0.5) {
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    this.el.style.setProperty('--dx', `${(clamp((0.5 - x) * 2.6) * 12).toFixed(1)}px`);   // the camera sees you mirrored
    this.el.style.setProperty('--dy', `${(clamp((y - 0.5) * 2.6) * 9).toFixed(1)}px`);
  }

  /** Everything another window needs to show the same owl. */
  get state() {
    const { style, dataset, hidden } = this.el;
    return { mood: dataset.mood, say: this.bubble.hidden ? '' : this.bubble.textContent, dx: style.getPropertyValue('--dx'), dy: style.getPropertyValue('--dy'), hidden };
  }

  watching(on) {
    this.eyeNote.hidden = !on;
    this.button.setAttribute('aria-label', on ? 'Let Hoot sleep and turn the camera off' : 'Wake Hoot and turn the camera on');
  }

  clock(text, alarm) {
    this.time.textContent = text;
    this.pop?.document.body.classList.toggle('alarm', alarm);
  }

  /** A small window of its own, so Hoot stays in sight while another tab or app is open. */
  async popOut() {
    if (this.pop) return this.pop.close();
    this.pop = await documentPictureInPicture.requestWindow({ width: 230, height: 300 });
    const doc = this.pop.document;
    doc.head.append(...['style.css', 'hoot.css'].map((file) => h('link', { rel: 'stylesheet', href: new URL(file, location.href).href })));
    doc.title = 'Hoot';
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
