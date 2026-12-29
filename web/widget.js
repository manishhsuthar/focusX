// The floating Hoot of the desktop app. He shows what the app reports and passes on what you press. No study logic here.
import { choices, h, showTime } from './dom.js';
import { draw, dress } from './hoot.js';
import { dancer } from './dance.js';
import { friendPicker, wardrobe, welcome } from './wardrobe.js';

const { desktop } = window;
const $ = (id) => document.getElementById(id);
const { body } = document;
const panel = $('panel');
const send = desktop.command;
let state = null;
let stage = null;                // which panel is built
let view = null;
let dressing = false;            // the wardrobe is open
let lastNote = '';
let worn = '';
let space = 700;                 // free height on the screen, Hoot included

/* ---------- Hoot, or the friend you chose ---------- */

const bubble = h('p', { class: 'say', role: 'status', hidden: true });
const button = h('button', { class: 'owl', type: 'button', 'aria-expanded': 'false' }, draw());
const time = h('span');
const camera = h('i', { title: 'Camera on' });
const pill = h('div', { class: 'pill', hidden: true }, camera, time);
$('owl').append(bubble, button, pill);
const follow = dancer($('owl'));

function setOpen(open) {
  if (open && !view) return;
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (!open) dressing = false;
  if (open) panel.querySelector('button:not(:disabled), input')?.focus({ preventScroll: true });
  render();
}

// Drag him anywhere, or throw him. A press that does not move is a click. In the air he is drawn by sky.js.
let press = null;
let flying = false;
let jolt = null;                 // set while the laptop shakes him, not your hand
let lastQuake;

/** His centre of mass in this window, and the room he needs around it when he sits here. */
function measure() {
  const art = button.querySelector('svg').getBoundingClientRect();
  const unit = art.width / 238;
  const [x, y] = [art.x + 114 * unit, art.y + 162 * unit];
  const box = $('owl').getBoundingClientRect();
  const low = (pill.hidden ? button : pill).getBoundingClientRect().bottom + 4;
  return { x, y, size: art.width, left: x - box.left, right: box.right - x, top: y - button.getBoundingClientRect().top + 6, bottom: low - y };
}

function lift(hand) {
  flying = true;
  const { look, dx, dy } = state.hoot;
  desktop.air({ phase: 'hold', ...measure(), hand, look, dx, dy });
}

desktop.onAir(({ phase, kind }) => {
  if (!flying) return;
  if (phase === 'drawn') {
    body.classList.add('away');
    if (jolt) desktop.air({ phase: 'jolt', x: screenX, y: screenY, ...jolt });
  }
  else if (phase === 'landed') {
    flying = false;
    requestAnimationFrame(() => {
      body.classList.remove('away');
      requestAnimationFrame(() => requestAnimationFrame(() => desktop.air({ phase: 'shown' })));
      if (kind !== 'placed' && !jolt) send('played', kind);
      jolt = null;
    });
  }
});

button.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || flying) return;
  press = { x: e.screenX, y: e.screenY, moved: false };
  button.setPointerCapture(e.pointerId);
  desktop.air({ phase: 'ready' });
});
button.addEventListener('pointermove', (e) => {
  if (!press) return;
  if (!press.moved) {
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) < 5) return;
    press.moved = true;
    lift({ x: press.x, y: press.y });
  }
  desktop.air({ phase: 'move', x: e.screenX, y: e.screenY });
});
for (const type of ['pointerup', 'pointercancel']) {
  button.addEventListener(type, (e) => {
    if (!press) return;
    if (press.moved) desktop.air({ phase: 'drop', x: e.screenX, y: e.screenY, calm: !state.playful });
    else desktop.air({ phase: 'idle' });
    setTimeout(() => { press = null; });      // the click event comes right after this one
  });
}
button.addEventListener('click', () => { if (!press?.moved) setOpen(panel.hidden); });

/* ---------- the panel, one for each stage ---------- */

/** Chips that are only rebuilt when something changed, so they keep the keyboard focus. */
function chipRow(name) {
  const box = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': name });
  let last = '';
  const key = (options, value) => JSON.stringify([options, value]);
  return {
    box,
    set(options, value, pick) {
      if (key(options, value) === last) return;
      last = key(options, value);
      choices(box, options, value, (v) => { last = key(options, v); pick(v); });
    },
  };
}

const PANELS = {
  plan() {
    const subjects = chipRow('Subject');
    const lengths = chipRow('Focus time');
    const add = h('form', {
      hidden: true, onsubmit: (e) => {
        e.preventDefault();
        const { name, exam } = e.target.elements;
        if (!name.value.trim()) return;
        send('subject', { name: name.value, exam: exam.value });
        e.target.reset();
        add.hidden = true;
      },
    }, h('label', {}, 'Subject', h('input', { name: 'name', required: true, maxLength: 40, autocomplete: 'off' })),
    h('label', {}, 'Exam date', h('input', { name: 'exam', type: 'date' })), h('div', { class: 'row' }, h('button', { class: 'main', 'data-icon': 'add' }, 'Add subject')));
    const more = h('button', { type: 'button', class: 'quiet', 'data-icon': 'add', onclick: () => { add.hidden = !add.hidden; if (!add.hidden) add.elements.name.focus(); } }, 'Add subject');
    const topic = h('input', { maxLength: 80, autocomplete: 'off', placeholder: 'Topic or chapter (optional)', 'aria-label': 'Topic or chapter', oninput: () => send('topic', topic.value) });
    const go = (withCamera) => () => { send('start', { camera: withCamera }); setOpen(false); };
    const start = h('button', { class: 'main', type: 'button', 'data-icon': 'play', onclick: go(true) });
    const plain = h('button', { class: 'quiet', type: 'button', 'data-icon': 'camera-off', onclick: go(false) }, 'Without camera');
    const hint = h('p', { class: 'soft' }, 'The first start opens a window to set up the camera.');
    const play = h('button', { class: 'quiet', type: 'button', 'data-icon': 'wave', onclick: () => send('poke') });
    const answer = (on, text) => h('button', { type: 'button', onclick: () => send('startup', on) }, text);
    const ask = h('div', { class: 'note', hidden: true }, h('p', {}, 'Shall I appear by myself when you turn on the computer?'), h('div', { class: 'row' }, answer(true, 'Yes, please'), answer(false, 'No, thanks')));
    return {
      nodes: [ask, h('h1', {}, 'What are you ', h('mark', {}, 'studying'), ' now?'), h('div', { class: 'chips' }, subjects.box, more), add, topic, lengths.box, h('div', { class: 'row' }, start, plain), hint, h('div', { class: 'row' }, play)],
      update({ plan, camera: cam, friend, askStartup }) {
        ask.hidden = !askStartup;
        subjects.set(plan.subjects, plan.subjectId, (id) => send('pick', { subjectId: id }));
        lengths.set(plan.lengths, plan.minutes, (minutes) => { start.textContent = `Start ${minutes} min`; send('pick', { minutes }); });
        if (!plan.subjects.length && !add.dataset.seen) { add.hidden = false; add.dataset.seen = '1'; }
        if (document.activeElement !== topic) topic.value = plan.topic;
        start.textContent = plan.busy ? 'Starting camera…' : `Start ${plan.minutes} min`;
        start.disabled = plain.disabled = plan.busy || !plan.subjects.length;
        hint.hidden = plan.ready;
        play.textContent = cam === 'on' ? `Let ${friend.name} sleep (camera off)` : `Play with ${friend.name} (camera on)`;
        play.disabled = cam === 'starting';
      },
    };
  },
  focus() {
    const what = h('h1');
    const status = h('p', { class: 'soft' });
    const pause = h('button', { type: 'button', 'data-icon': 'washroom', onclick: () => { send('pause'); setOpen(false); } });
    const text = h('input', { maxLength: 200, autocomplete: 'off', placeholder: 'Write it here, see it in the break', 'aria-label': 'Thought to park' });
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); if (text.value.trim()) send('park', text.value); text.value = ''; setOpen(false); } },
      h('label', {}, 'A thought that will not leave you alone?', text), h('div', { class: 'row' }, h('button', { 'data-icon': 'thought' }, 'Park it')));
    return {
      nodes: [what, status, h('div', { class: 'row' }, pause, h('button', { type: 'button', class: 'quiet', 'data-icon': 'end', onclick: () => send('end') }, 'End block')), form],
      update(s) {
        what.textContent = s.what;
        status.textContent = s.status;
        pause.textContent = s.paused ? 'I am back' : 'Washroom';
        pause.classList.toggle('main', s.paused);
      },
    };
  },
  review() {
    const title = h('h1');
    const text = h('p', { class: 'soft' });
    const causes = chipRow('What pulled you away most?');
    const why = h('div', {}, h('p', { class: 'soft' }, 'What pulled you away most?'), causes.box);
    const recall = h('textarea', { rows: 3, maxLength: 1500, placeholder: 'Two or three lines, from memory', 'aria-label': 'What do you remember?' });
    return {
      nodes: [title, text, why, h('form', { onsubmit: (e) => { e.preventDefault(); send('review', recall.value); setOpen(false); } },
        h('label', {}, 'Close the book. What do you remember?', recall), h('button', { class: 'main', 'data-icon': 'coffee' }, 'Save and take a break'))],
      update({ review }) {
        title.textContent = review.title;
        text.textContent = review.text;
        why.hidden = !review.causes.length;
        causes.set(review.causes, review.cause, (c) => send('cause', c));
      },
    };
  },
  break() {
    const what = h('h1');
    const clock = h('p', { class: 'big' });
    const idea = h('h1');
    const text = h('p', { class: 'soft' });
    return {
      nodes: [what, clock, idea, text, h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', 'data-icon': 'play', onclick: () => send('next') }, 'Next block'),
        h('button', { type: 'button', 'data-icon': 'shuffle', onclick: () => send('idea') }, 'Another idea'))],
      update(s) {
        what.textContent = s.rest.what;
        showTime(clock, s.time);
        idea.textContent = s.rest.title;
        idea.dataset.icon = s.rest.icon;
        text.textContent = s.rest.text;
      },
    };
  },
};

PANELS.welcome = () => {
  const { nodes, set } = welcome({ friend: state.friend, you: state.you, befriend: (change) => send('friend', change), callMe: (you) => send('you', you), canStart: state.startup !== null, done: (early) => { if (state.startup !== null) send('startup', early); send('met'); } });
  return { nodes, update({ friend }) { set(friend); } };
};

PANELS.wardrobe = () => {
  const picker = friendPicker(state.friend, (change) => send('friend', change));
  const clothing = wardrobe(state.outfit, (slot, item) => send('wear', { slot, item }), { size: state.friend.size, resize: (size) => send('friend', { size }) });
  return {
    nodes: [h('h1', {}, 'Your study friend'), picker.cards, picker.name, clothing,
      h('div', { class: 'row' }, h('button', { class: 'main', type: 'button', 'data-icon': 'check', onclick: () => { dressing = false; render(); } }, 'Done'))],
    update({ friend }) { picker.set(friend); },
  };
};

const note = h('p', { class: 'note', role: 'alert', hidden: true });
const reload = h('button', { type: 'button', hidden: true, onclick: () => send('reload') }, 'Reload');
const today = h('span');
const report = h('button', { type: 'button', class: 'quiet', 'data-icon': 'report', onclick: () => open('report') }, 'Report');
const clothes = h('button', { type: 'button', class: 'quiet', 'data-icon': 'look', onclick: () => { dressing = true; render(); panel.scrollTop = 0; } }, 'Change look');
const settings = h('button', { type: 'button', class: 'quiet', 'data-icon': 'settings', onclick: () => open('setup') }, 'Settings');
const foot = h('div', { class: 'foot' }, today, clothes, report, settings,
  h('button', { type: 'button', class: 'quiet', 'data-icon': 'window', onclick: () => open('study') }, 'Full window'), h('button', { type: 'button', class: 'quiet', 'data-icon': 'quit', onclick: () => send('quit') }, 'Quit'));

function open(page) {
  setOpen(false);
  send('open', page);
}

/* ---------- showing the state ---------- */

const fitPanel = () => body.style.setProperty('--room', `${Math.max(220, space - $('owl').offsetHeight - 14)}px`);

function render() {
  if (!state) return;
  if (dressing && ['focus', 'review'].includes(state.stage)) dressing = false;      // back to work
  const next = dressing ? 'wardrobe' : state.stage;
  const met = stage === 'welcome' && next === 'plan';
  if (next !== stage) {
    stage = next;
    view = PANELS[stage]();
    panel.replaceChildren(note, reload, ...view.nodes, foot);
    if (['welcome', 'review'].includes(stage)) { panel.hidden = false; button.setAttribute('aria-expanded', 'true'); }     // the moments that need an answer
  }
  view.update(state);
  if (met) panel.querySelector('form input').focus();      // the first subject is next
  if (state.note && state.note !== lastNote) panel.hidden = false;
  lastNote = note.textContent = state.note;
  note.hidden = !state.note;
  reload.hidden = !state.broken;
  report.hidden = settings.hidden = stage === 'focus';
  foot.hidden = stage === 'welcome';
  clothes.hidden = ['focus', 'review', 'wardrobe'].includes(stage);
  today.textContent = state.today;
  today.hidden = !state.today;

  const { hoot, quake, friend } = state;
  if (document.title !== friend.name) { document.title = friend.name; button.setAttribute('aria-label', `${friend.name}. Open the focusX menu`); }
  if (quake && quake.id !== lastQuake) {
    lastQuake = quake.id;
    if (!flying && !press && panel.hidden && !state.alarm) { jolt = { power: quake.power, dir: quake.dir }; lift(null); }
  }
  if (hoot.look && JSON.stringify(hoot.look) !== worn) { worn = JSON.stringify(hoot.look); dress($('owl'), hoot.look); }
  $('owl').dataset.mood = hoot.mood;
  $('owl').toggleAttribute('data-nod', hoot.nod);
  follow(hoot.nod || hoot.mood === 'dance' ? state.music : null);
  $('owl').style.setProperty('--dx', hoot.dx);
  $('owl').style.setProperty('--dy', hoot.dy);
  if (bubble.textContent !== hoot.say) bubble.textContent = hoot.say;
  if (hoot.icon) bubble.dataset.icon = hoot.icon; else delete bubble.dataset.icon;
  bubble.hidden = !hoot.say;
  showTime(time, state.time);
  camera.hidden = state.camera !== 'on';
  pill.hidden = !state.time && camera.hidden;
  pill.classList.toggle('stopped', state.paused || state.alarm);
  body.classList.toggle('ringing', state.alarm);
  document.documentElement.dataset.marker = state.marker;
}

desktop.onState((next) => { state = next; render(); });
desktop.onPlace(({ side, vert, room }) => {
  body.classList.toggle('left', side === 'left');
  body.classList.toggle('right', side !== 'left');
  body.classList.toggle('top-half', vert === 'top');
  body.classList.toggle('bottom', vert !== 'top');
  space = room;
  fitPanel();
});
body.classList.add('right', 'bottom');

new ResizeObserver(() => {
  fitPanel();
  const { width, height } = $('stack').getBoundingClientRect();
  desktop.size({ w: width, h: height });
}).observe($('stack'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
// Clicking somewhere else closes the panel. The short wait ignores focus that is only lost for a blink.
addEventListener('blur', () => setTimeout(() => { if (!['welcome', 'review'].includes(stage) && !press && !document.hasFocus()) setOpen(false); }, 150));
desktop.ready();
