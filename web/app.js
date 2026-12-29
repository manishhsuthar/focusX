import { $, h, choices, clockTime, countdown, duration, ribbon, showTime } from './dom.js';
import { Camera } from './camera.js';
import { CALIBRATION_VERSION, DEFAULT_CALIBRATION, LOOK, createAttention, fit, middle, relearnBook, splitFor } from './attention.js';
import { Block, FOCUS, isDistraction, suggestLength } from './engine.js';
import { Alarm } from './alarm.js';
import { Hoot } from './hoot.js';
import { Ears } from './ears.js';
import { Held, remark, worthSaying } from './held.js';
import { Reactions } from './reactions.js';
import { greeting, isLate, lookFor, nextExam, outfitFrom, partOfDay } from './looks.js';
import { dayKey, daysUntil, totals } from './stats.js';
import { renderReport } from './report.js';
import { renderSetup } from './setup.js';
import { welcome } from './wardrobe.js';
import { FRIENDS, changeFriend, cleanName, friendFrom } from './friends.js';

const DEFAULTS = {
  breakMin: 5, longBreakMin: 15, longEvery: 4, graceSec: 4, level: 'normal', alarm: 'loud', watchPhone: true, things: true, dance: true, buddy: 'on', theme: 'auto', marker: 'sun',
};
export const CAUSES = {
  pen: 'Playing with pen', thoughts: 'My own thoughts', people: 'People or noise', tired: 'Tired', hard: 'Topic was hard or boring',
  laptop: 'Something on the laptop', other: 'Something else',
};
const IDEAS = [
  { icon: 'water', title: 'Washroom, then water', text: 'Go even if you only half need to, so it does not interrupt the next block. Fill your bottle on the way back.' },
  { icon: 'walk', title: 'Walk for two minutes', text: 'Any room, any direction. Just get out of the chair.' },
  { icon: 'far', title: 'Look far away', text: 'Go to a window and look at the farthest thing you can see for 20 seconds. Do it three times.' },
  { icon: 'stretch', title: 'Loosen up', text: 'Roll your shoulders ten times. Turn your head slowly to each side. Shake out your hands and wrists.' },
  { icon: 'breathe', title: 'Breathe slowly', text: 'Breathe in while the bar grows, out while it shrinks. Ten rounds.', breathe: true },
  { icon: 'tidy', title: 'Clear the desk', text: 'Leave only the book, water and one pen. Put the pen out of reach unless the next block needs writing.' },
  { icon: 'water', title: 'Wash your face', text: 'Cold water, then a small snack if you are hungry.' },
];

const BEDTIME = { icon: 'bed', title: 'Go to bed', text: 'It is late. Sleep is when your brain stores what you studied today. One more tired hour costs more than it gives.' };
const DAYLIGHT = { icon: 'sun', title: 'Get some daylight', text: 'Open the curtains or step outside for a few minutes. Morning light wakes your brain better than your phone does.' };

const { desktop } = window;   // only in the desktop app, see desktop/preload.cjs
const store = { doc: null, saving: null, again: false, broken: false };
const ui = { page: 'study', stage: 'plan', subjectId: null, minutes: null, idea: 0 };
let block = null;             // the running Block
let meta = null;              // its id, subject, topic and notes
let read = null;              // attention reader
let pausedFor = null;         // null or { left, backSince } while in the washroom
let rest = null;              // the running break
let starting = false;
let calibration = null;       // set-up dialog state
let youtube = 'none';
let lastSecond = 0;
let lastState = null;
const alarm = new Alarm(() => store.doc.settings.alarm);
const chime = (notes, volume) => alarm.chime(notes, volume);
let lock = null;

/* ---------- saving ---------- */

async function api(path, body) {
  const res = await fetch(`/api/${path}`, body && {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-FocusX': '1' }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

function banner(text) {
  $('banner').textContent = text;
  $('banner').hidden = !text;
}

export async function save() {
  if (store.broken) return;
  if (store.saving) { store.again = true; return store.saving; }
  store.saving = (async () => {
    try {
      do {
        store.again = false;
        const { status, body } = await api('data', store.doc);
        if (status === 409) {
          store.broken = true;
          banner('focusX was changed in another tab, so this tab has stopped saving. Close the other tab, then reload this one.');
          return;
        }
        if (status !== 200) throw new Error(body.error);
        store.doc.rev = body.rev;
        banner('');
      } while (store.again);
    } catch {
      banner('Not saved: focusX cannot reach its study log. Start focusX again and this page will catch up.');
    } finally {
      store.saving = null;
    }
  })();
  return store.saving;
}

let soon = 0;
/** For things that change many times a second, such as a name you are typing or the colour slider. */
function saveSoon() {
  clearTimeout(soon);
  soon = setTimeout(() => { soon = 0; save(); }, 400);
}

async function loadLog() {
  const { status, body } = await api('data');
  if (status !== 200) throw new Error(body.error);
  store.doc = {
    rev: body.rev ?? 0, subjects: body.subjects ?? [], blocks: body.blocks ?? [], breaks: body.breaks ?? [],
    thoughts: body.thoughts ?? [], calibration: body.calibration?.version === CALIBRATION_VERSION ? body.calibration : null,
    settings: { ...DEFAULTS, ...body.settings }, trace: body.trace ?? null, lastTest: body.lastTest ?? null,
  };
  if (body.draft) {             // the browser closed in the middle of a block
    if (body.draft.focusedSec >= 30) store.doc.blocks.push(body.draft);
    save();
  }
}

/* ---------- sound and notices ---------- */

function notify(title, body) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification(title, { body, tag: 'focusx', renotify: true, icon: 'icon.svg' });
  n.onclick = () => { window.focus(); n.close(); };
}

async function keepScreenOn(on) {
  try {
    if (on && !lock && !document.hidden) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!on) await lock?.release();
  } catch { /* the screen may dim; nothing else depends on it */ }
}

/* ---------- camera ---------- */

const hoot = new Hoot({ onPoke: pokeHoot });
const reactions = new Reactions();
const held = new Held();
const shown = {};               // how often each thing got a remark
let peek = null;                // your friend looks at your hand for a moment
let awakeSince = 0;

const THINGS_PLAY = 1000;       // ms between two looks at your hands
const THINGS_STUDY = 5000;     // one look costs over half a second of one processor core

const camera = new Camera({ onTick, hands: () => store.doc.settings.buddy !== 'off', onStatus: (state, message) => {
  hoot.watching(state === 'on');
  if (state === 'failed' && block) banner(`${message} The clock is paused. End the block, or fix the camera and press Resume.`);
} });

const newReader = (extra) => createAttention({
  calibration: store.doc.calibration ?? DEFAULT_CALIBRATION, level: store.doc.settings.level, watchPhone: store.doc.settings.watchPhone, ...extra,
});

/** Runs about four times a second, driven by the worker so it never slows down in the background. */
function onTick(now, sample) {
  const { things, buddy } = store.doc.settings;
  camera.watchThings(!things || buddy === 'off' || calibration ? 0 : !block ? THINGS_PLAY : buddy === 'on' && !pausedFor ? THINGS_STUDY : 0);
  look(now, sample);
  publish();
}

function look(now, sample) {
  groove();
  dressHoot(now);
  if (sample?.shake) shook(now, sample.shake);
  if (calibration) calibrationTick(now, sample);
  if (block) return blockTick(now, sample);
  if (rest) breakTick(now);
  if (!calibration && camera.state === 'on') playTick(now, sample);
}

/* ---------- Hoot, or the friend you chose ---------- */

const PLAY_LIMIT = 3 * 60_000;   // outside a block Hoot goes back to sleep by himself, so the camera is never left on
const quietMood = () => (rest ? 'rest' : camera.state === 'on' ? 'calm' : 'sleep');

/** Paper, blackboard or like the computer, and the colour of the highlighter. */
function paintPage() {
  const { theme, marker } = store.doc.settings;
  Object.assign(document.documentElement.dataset, { theme, marker });
}

const showHoot = () => { hoot.el.hidden = store.doc.settings.buddy === 'off'; hearMusic(); };

let ears = null;                 // only in the desktop app
let canHear = false;

/** Music plays on this computer: he dances. While you study he only nods, and the alarm always comes first. */
async function hearMusic() {
  const { dance, buddy } = store.doc.settings;
  if (ears) canHear = await ears.hear(dance && buddy !== 'off');
}

function groove() {
  if (!ears) return;
  ears.deaf = alarm.on;
  const studying = block && !pausedFor;
  const still = !ears.music || alarm.on || calibration || (studying && store.doc.settings.buddy !== 'on');
  hoot.dance(still ? '' : studying ? 'nod' : 'dance');
}

const TOYS = 3;                  // after this many throws in a block he stops playing, so you keep studying
let toys = 0;
const playful = () => !block || (store.doc.settings.buddy === 'on' && toys < TOYS);

/** You threw Hoot around in the desktop app and he has landed. */
function played(kind) {
  if (alarm.on) return;
  if (block) toys += 1;
  hoot.react(block && toys >= TOYS ? 'enough' : kind);
}

const CALM_AFTER_QUAKE = 6000;
let quake = null;                // the last shake of the laptop: { id, power, dir }

/** The laptop shook. The floating Hoot tumbles, see physics.js; in the browser he only gets a fright. */
function shook(now, { power, dir }) {
  const { buddy } = store.doc.settings;
  if (calibration || alarm.on || buddy === 'off' || (block && buddy === 'calm') || now - (quake?.id ?? 0) < CALM_AFTER_QUAKE) return;
  quake = { id: now, power, dir };
  hoot.react('quake');
}

let greeted = '';

/** Clothes and greeting follow the clock, so they also change while focusX stays open. */
function dressHoot(now) {
  if (!store.doc) return;
  const { kind, name, size } = friendFrom(store.doc.settings.friend);
  hoot.meet(name);
  const exam = nextExam(store.doc.subjects, now);
  hoot.dress({ ...lookFor(outfitFrom(store.doc.settings.outfit), now, { exam, asleep: hoot.base === 'sleep' && !hoot.groove, studying: !!block, music: !!hoot.groove }), kind, size });
  const hour = isLate(now) ? 'late' : partOfDay(now);
  if (block || ui.stage !== 'plan' || greeted === hour) return;
  greeted = hour;
  hoot.greet(greeting(now, exam, cleanName(store.doc.settings.you)) + (desktop && hour !== 'late' ? ' Click me to start.' : ''));
}

function wear(slot, item) {
  store.doc.settings.outfit = { ...outfitFrom(store.doc.settings.outfit), [slot]: item };
  dressHoot(Date.now());
  saveSoon();
}

/** Another character, name or size for your study friend. */
function befriend(change) {
  const { settings } = store.doc;
  settings.friend = changeFriend(friendFrom(settings.friend), change);
  dressHoot(Date.now());
  hello?.set(settings.friend);           // chosen in the other window
  if (change.kind && !block) hoot.greet(`${FRIENDS[settings.friend.kind].call} I am ${settings.friend.name}.`);
  saveSoon();
  return settings.friend;
}

/** You opened the laptop again: a wave first, then the greeting for this hour. */
function sayHello() {
  hoot.react('wave');
  setTimeout(() => { greeted = ''; dressHoot(Date.now()); }, 2800);
}

/** Only for someone who has never used focusX. */
const isNew = ({ settings, subjects, blocks }) => !settings.met && !subjects.length && !blocks.length;

let hello = null;
function renderWelcome() {
  const { settings } = store.doc;
  hello = welcome({
    friend: friendFrom(settings.friend), you: settings.you ?? '', befriend, callMe, canStart: startup !== null,
    done: (early) => { if (startup !== null) startWithComputer(early); meet(); },
  });
  $('welcome-body').replaceChildren(...hello.nodes);
}

function meet() {
  store.doc.settings.met = true;
  store.doc.settings.friend ??= friendFrom(null);
  save();
  show('plan');
  $('add-subject').elements.name.focus();
}

function callMe(you) {
  store.doc.settings.you = cleanName(you);
  saveSoon();
}

/** Outside a block, a click wakes Hoot (camera on) or lets him sleep (camera off). */
async function pokeHoot() {
  if (ui.stage === 'welcome') return hoot.react('wave');
  if (block || camera.state === 'starting') return;
  if (camera.state === 'on') {
    camera.stop();
    return hoot.set(quietMood());
  }
  hoot.say('Opening my eyes…');
  try {
    await camera.start();
    awakeSince = Date.now();
    hoot.set(quietMood());
    hoot.react('wave');
  } catch (err) { hoot.say(err.message); }
}

function answer(sample, studying, front, state) {
  if (!sample || sample.stopped) return;
  if (peek && sample.t < peek.until) hoot.look(peek.x, peek.y);
  else if (sample.box) hoot.look((sample.box[0] + sample.box[2]) / 2, (sample.box[1] + sample.box[3]) / 2);
  const name = reactions.read({ ...sample, front }, studying);
  if (name) hoot.react(name, { quiet: studying });
  const { friend, watchPhone } = store.doc.settings;
  const thing = sample.held && worthSaying(sample.held.name, studying, state, watchPhone) ? held.read(sample.held, sample.t, studying) : null;
  if (!thing) return;
  shown[thing] = (shown[thing] ?? -1) + 1;
  hoot.notice(remark(thing, friendFrom(friend).kind, shown[thing]), thing);
  peek = { x: sample.held.x, y: sample.held.y, until: sample.t + 2.5 };
}

function playTick(now, sample) {
  answer(sample, false, Math.abs(sample?.yaw ?? 90) < 20);
  if (now - awakeSince > PLAY_LIMIT) {
    camera.stop();
    hoot.set(quietMood());
  }
}

function hootTick(state, sample) {
  const away = isDistraction(state);
  hoot.set(pausedFor ? 'wait'
    : away && block.mode === 'distracted' ? { phone: 'phone', gone: 'search', sleepy: 'worry' }[state] ?? 'alarm'
      : away ? 'curious' : state === 'book' ? 'read' : 'calm');
  hoot.clock(countdown(block.plannedSec - block.focusedSec), alarm.on);
  if (store.doc.settings.buddy === 'on' && FOCUS.has(state) && block.mode === 'focus' && !pausedFor) answer(sample, true, state === 'screen', state);
  else if (sample?.box) hoot.look((sample.box[0] + sample.box[2]) / 2, (sample.box[1] + sample.box[3]) / 2);
}

/* ---------- what the camera sees ---------- */

const box = h('div', { class: 'cal-box', hidden: true });
const label = h('p', { class: 'cal-live', id: 'cal-live' });
const view = h('div', { class: 'cal-view' }, camera.video, box, label);

function openView(host) {
  host.replaceChildren(view);
  camera.video.play().catch(() => {});   // taking a video off the page pauses it
}

function closeView() {
  view.remove();
  $('show-camera').setAttribute('aria-expanded', 'false');
  $('show-camera').textContent = 'Show camera';
}

function showLook(sample, text, good) {
  if (!view.isConnected) return;
  const { videoWidth: w, videoHeight: height } = camera.video;
  if (w) view.style.aspectRatio = `${w} / ${height}`;
  label.textContent = text;
  label.classList.toggle('bad', !good);
  box.hidden = !sample?.box;
  if (!sample?.box) return;
  const [x0, y0, x1, y1] = sample.box;
  box.classList.toggle('bad', !good);
  box.style.cssText = `left:${(1 - x1) * 100}%;top:${y0 * 100}%;width:${(x1 - x0) * 100}%;height:${(y1 - y0) * 100}%`;   // the picture is mirrored
}

/* ---------- plan ---------- */

export const subjects = () => store.doc.subjects.filter((s) => !s.archived)
  .sort((a, b) => (a.exam ?? '9').localeCompare(b.exam ?? '9'));
const subjectName = (id) => store.doc.subjects.find((s) => s.id === id)?.name ?? 'Deleted subject';

export function examNote(subject) {
  if (!subject.exam) return null;
  const d = daysUntil(subject.exam);
  return d < 0 ? 'exam done' : d === 0 ? 'exam today' : d === 1 ? 'exam tomorrow' : `exam in ${d} days`;
}

export function addSubject(name, exam) {
  const subject = { id: crypto.randomUUID(), name: name.trim(), exam: exam || null, goalMin: 120, slot: store.doc.subjects.length };
  store.doc.subjects.push(subject);
  save();
  return subject;
}

const subjectChoices = () => subjects().map((s) => ({ value: s.id, label: s.name, note: examNote(s) }));

function lengthChoices() {
  const suggested = suggestLength(store.doc.blocks.at(-1), isLate(Date.now()));
  ui.minutes ??= suggested;
  return [...new Set([10, 15, 25, 40, 50, suggested, ui.minutes])].sort((a, b) => a - b)
    .map((m) => ({ value: m, label: `${m} min`, note: m === suggested && store.doc.blocks.length ? 'suggested' : null }));
}

function renderPlan() {
  const list = subjects();
  if (!list.some((s) => s.id === ui.subjectId)) {
    const last = store.doc.blocks.at(-1)?.subjectId;
    ui.subjectId = list.some((s) => s.id === last) ? last : list[0]?.id ?? null;
  }
  choices($('subject-chips'), subjectChoices(), ui.subjectId,
    (id) => { ui.subjectId = id; });
  $('subject-chips').append(h('button', {
    type: 'button', class: 'quiet', 'data-icon': 'add', onclick: () => { $('add-subject').hidden = false; $('add-subject').elements.name.focus(); },
  }, 'Add subject'));
  if (!list.length) $('add-subject').hidden = false;

  const pick = (m) => { ui.minutes = m; $('start').textContent = `Start ${m} min`; };
  choices($('length-chips'), lengthChoices(), ui.minutes, pick);
  pick(ui.minutes);
  $('start').disabled = $('start-nocam').disabled = !list.length;
  $('plan-hint').textContent = store.doc.calibration
    ? 'The clock runs only while you look at your laptop or book. Video stays on this computer and is never saved.'
    : 'First start takes a minute to set up the camera. Video stays on this computer and is never saved.';
}

function show(stage) {
  ui.stage = stage;
  for (const id of ['welcome', 'plan', 'focus', 'review', 'break']) $(id).hidden = id !== stage;
  document.body.classList.toggle('focusing', stage === 'focus');
  $('diary').hidden = ['welcome', 'focus'].includes(stage);
  if (stage === 'welcome') renderWelcome();
  if (stage === 'plan') { renderPlan(); $('plan-time').textContent = clockTime(Date.now()); }
  if (stage !== 'focus') { document.title = 'focusX'; renderDiary(); hoot.clock('', false); }
  if (stage === 'plan' || stage === 'break') hoot.set(quietMood());
}

function renderDiary() {
  const today = dayKey(Date.now());
  const blocks = store.doc.blocks.filter((b) => dayKey(b.start) === today);
  const longest = Math.max(...blocks.map((b) => b.segments.at(-1)?.[1] ?? 0), 1);
  const lines = blocks.toReversed().map((b) => {
    const strip = h('div', { class: 'ribbon' });
    requestAnimationFrame(() => ribbon(strip, b.segments, longest));
    return h('div', { class: 'line' }, h('div', { class: 'margin' }, clockTime(b.start)), h('div', { class: 'body' },
      h('div', { class: 'sum' }, h('span', {}, [subjectName(b.subjectId), b.topic].filter(Boolean).join(': ')),
        h('span', {}, `${duration(b.focusedSec)} focused, ${b.distractions.length} ${b.distractions.length === 1 ? 'drift' : 'drifts'}`)), strip));
  });
  const t = totals(blocks);
  if (blocks.length) {
    lines.unshift(h('div', { class: 'line total' }, h('div', { class: 'margin' }, 'Today'),
      h('div', { class: 'body' }, `${duration(t.focused)} of real focus`)));
  }
  $('diary').replaceChildren(...lines);
}

/* ---------- a focus block ---------- */

async function start(withCamera, fromHoot = false) {
  if (block || starting) return;
  starting = true;
  try {
    if (await getReady(withCamera, fromHoot)) begin(withCamera);
  } finally { starting = false; }
}

async function getReady(withCamera, fromHoot) {
  alarm.unlock();               // browsers allow sound only after a click
  if (withCamera) {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    if (!store.doc.calibration) {
      if (fromHoot) desktop.window('show');       // the set-up needs a big picture
      const saved = await calibrate();
      if (fromHoot) desktop.window('hide');
      if (!saved) return false;
    }
    $('start').disabled = true;
    $('start').textContent = 'Starting camera…';
    try {
      await camera.start();
    } catch (err) {
      banner(err.message);
      return false;
    } finally {
      $('start').disabled = false;
      $('start').textContent = `Start ${ui.minutes} min`;
    }
  }
  banner('');
  return true;
}

function begin(withCamera) {
  toys = 0;
  if (!withCamera && camera.state === 'on') camera.stop();
  block = new Block({ plannedSec: ui.minutes * 60, graceSec: store.doc.settings.graceSec, startedAt: Date.now() });
  meta = { id: crypto.randomUUID(), subjectId: ui.subjectId, topic: $('topic').value.trim(), withCamera, youtubeSec: 0 };
  read = newReader();
  pausedFor = null;
  rest = null;
  youtube = 'none';
  lastSecond = 0;
  lastState = null;
  store.doc.trace = { block: meta.id, rows: [] };
  $('focus-time').textContent = clockTime(block.startedAt);
  $('show-camera').hidden = !withCamera;
  $('focus-what').replaceChildren(subjectName(meta.subjectId), meta.topic ? h('span', {}, `: ${meta.topic}`) : '');
  $('washroom').firstChild.textContent = 'Washroom ';
  show('focus');
  keepScreenOn(true);
  paint(withCamera ? 'screen' : 'timer');
}

const WORDS = {
  screen: 'On your laptop', book: 'On your book', timer: 'Timer only, camera is off', washroom: 'Take your time. The clock waits for you.',
  off: 'The camera stopped, so the clock is paused.', glance: 'Looked away',
  away: 'Look back at your work!', gone: 'Come back to your desk!',
  phone: 'Phone spotted. Put it away and the clock runs again.', sleepy: 'Open your eyes! Sleepy? Stand up for a moment.',
  youtube: 'YouTube is asking: is this video for study?',
};

function currentState(sample) {
  if (!meta.withCamera) return youtube === 'asking' ? 'youtube' : 'timer';
  if (camera.state !== 'on' || !sample || sample.stopped) return 'off';
  const seen = read(sample);
  return youtube === 'asking' ? 'youtube' : seen;
}

function blockTick(now, sample) {
  let state = currentState(sample);
  if (pausedFor) {
    // Resume by itself, but only after it has seen you leave and then sit down again.
    if (sample && !sample.stopped) {
      const here = sample.face && FOCUS.has(state);
      if (!sample.face) { pausedFor.goneSince ??= now; if (now - pausedFor.goneSince > 3000) pausedFor.left = true; } else pausedFor.goneSince = null;
      pausedFor.backSince = here && pausedFor.left ? pausedFor.backSince ?? now : null;
      if (pausedFor.backSince && now - pausedFor.backSince > 2500) { togglePause(); chime([660, 520], 0.1); }
    }
    if (pausedFor) state = 'washroom';
  }
  showLook(sample, pausedFor ? 'Paused' : NAMES[state] ?? 'Camera restarting', FOCUS.has(state) || !!pausedFor);
  const before = block.last;
  const events = block.tick(now, state);
  if (youtube === 'study' && FOCUS.has(state)) meta.youtubeSec += Math.min(2, (now - before) / 1000);

  for (const e of events) {
    if (e.type === 'distracted') {
      notify(`Back to ${subjectName(meta.subjectId)}`, WORDS[e.kind] ?? WORDS.away);
    } else if (e.type === 'complete') return finish();
  }
  alarm.update(now, block.mode === 'distracted' && isDistraction(state));
  document.body.classList.toggle('alarm', alarm.on);
  hootTick(state, sample);

  const second = Math.floor(now / 1000);
  if (second === lastSecond && state === lastState && !events.length) return;
  const newSecond = second !== lastSecond;
  lastSecond = second;
  lastState = state;
  paint(state);
  if (!newSecond) return;
  if (sample && !sample.stopped) {   // head angles of the latest block only, to tune the tracker if it gets you wrong
    const from = sample.face ? sample : sample.body;
    store.doc.trace.rows.push([Math.round(block.elapsed), sample.face ? 'f' : from ? 'b' : '-', Math.round(from?.yaw ?? 0), Math.round(from?.pitch ?? 0), state,
      Math.round(sample.body?.yaw ?? 0), Math.round(sample.body?.pitch ?? 0), sample.faces,
      ...['x', 'y', 'size', 'open'].map((k) => Math.round((sample[k] ?? 0) * 100)), Math.round(sample.headYaw ?? 0), Math.round(sample.headPitch ?? 0)]);
  }
  if (second % 2 === 0) sendLive(true);
  if (second % 10 === 0) { store.doc.draft = record(); save(); }
}

function paint(state) {
  const stopped = block.mode === 'distracted' || !!pausedFor || state === 'off';
  const left = countdown(block.plannedSec - block.focusedSec);
  showTime($('clock-text'), left);
  $('clock').classList.toggle('stopped', stopped);
  const alert = block.mode === 'distracted' && isDistraction(state);
  const word = !alert && isDistraction(state) ? 'glance' : state;
  $('status').classList.toggle('alert', alert);
  const text = $('status').lastElementChild;
  if (text.textContent !== WORDS[word]) text.textContent = WORDS[word];
  const dot = $('status').firstElementChild;
  dot.dataset.icon = { screen: 'laptop', timer: 'timer', book: 'book', glance: 'eye', washroom: 'washroom', off: 'washroom', phone: 'phone', gone: 'gone', sleepy: 'sleepy' }[word] ?? 'away';
  dot.style.color = { screen: 'var(--s1)', timer: 'var(--s1)', book: 'var(--s3)' }[word] ?? '';
  document.title = alert ? `Come back! ${left}` : pausedFor ? `Paused ${left}` : `${left} ${subjectName(meta.subjectId)}`;
  const base = block.segments.at(-1)?.[1] ?? 0;
  const live = block.heldSec ? [...block.segments, [base, base + block.heldSec, block.mode === 'returning' ? block.lastFocus : state]] : block.segments;
  ribbon($('ribbon'), live, Math.max(block.plannedSec, block.elapsed), { legend: true });
}

async function sendLive(running) {
  try {
    const { body } = await api('live', { running, block: meta?.id ?? null, subject: meta ? subjectName(meta.subjectId) : '' });
    youtube = running ? body.youtube?.state ?? 'none' : 'none';
  } catch { youtube = 'none'; }
}

async function togglePause() {
  if (!block) return;
  if (!pausedFor && camera.state !== 'on' && meta.withCamera) {   // "Resume" after the camera failed
    try { await camera.start(); banner(''); } catch (err) { banner(err.message); }
    return;
  }
  pausedFor = pausedFor ? null : { left: false, backSince: null, goneSince: null };
  $('washroom').firstChild.textContent = pausedFor ? 'I am back ' : 'Washroom ';
}

const record = () => ({ id: meta.id, subjectId: meta.subjectId, topic: meta.topic, youtubeSec: Math.round(meta.youtubeSec), camera: meta.withCamera, ...block.toJSON() });

function finish() {
  if (!block) return;
  block.end();
  const done = record();
  const { capped } = block;
  block = null;
  closeView();
  alarm.update(0, false);
  document.body.classList.remove('alarm');
  camera.stop();
  keepScreenOn(false);
  sendLive(false);
  delete store.doc.draft;
  if (done.focusedSec < 30) { save(); show('plan'); return; }   // started by mistake
  store.doc.blocks.push(done);
  save();
  chime([520, 660, 780], 0.2);
  hoot.set('party');
  notify('Block done', `${duration(done.focusedSec)} of real focus. Time for a break.`);

  ui.minutes = null;
  meta.record = done;
  $('review-time').textContent = clockTime(done.end);
  $('review-title').textContent = `${duration(done.focusedSec)} of real focus`;
  const n = done.distractions.length;
  $('review-text').textContent = [
    n ? `You drifted ${n} ${n === 1 ? 'time' : 'times'}, ${duration(done.awaySec)} in total.` : 'You did not drift once.',
    `Longest unbroken stretch: ${duration(done.bestStreak)}.`,
    capped ? 'You have sat here long enough, so take the break now. The next block will be shorter.' : '',
  ].filter(Boolean).join(' ');
  $('cause-field').hidden = !n;
  choices($('cause-chips'), Object.entries(CAUSES).map(([value, label]) => ({ value, label })), null, (c) => { done.cause = c; });
  $('recall').value = '';
  show('review');
  ribbon($('review-ribbon'), done.segments, done.segments.at(-1)[1], { legend: true });
}

/* ---------- break ---------- */

function takeBreak() {
  const { settings } = store.doc;
  const today = store.doc.blocks.filter((b) => dayKey(b.start) === dayKey(Date.now()));
  const long = today.length % settings.longEvery === 0;
  rest = { start: Date.now(), plannedSec: (long ? settings.longBreakMin : settings.breakMin) * 60, over: false };
  $('break-what').textContent = long ? 'Long break. You have earned it.' : 'Break';
  $('break-time').textContent = clockTime(rest.start);
  ui.idea = today.length % 2 ? 0 : ui.idea + 1;
  ui.special = isLate(Date.now()) ? BEDTIME : today.length === 1 && partOfDay(Date.now()) === 'morning' ? DAYLIGHT : null;
  renderIdea();
  renderParked();
  show('break');
  breakTick(Date.now());
}

function renderIdea() {
  const idea = ui.special ?? IDEAS[ui.idea % IDEAS.length];
  $('idea-title').textContent = idea.title;
  $('idea-title').dataset.icon = idea.icon;
  $('idea-text').textContent = idea.text;
  $('breath').hidden = !idea.breathe;
}

function breakTick(now) {
  const left = rest.plannedSec - (now - rest.start) / 1000;
  const text = left > 0 ? countdown(left) : '0:00';
  if ($('break-clock').textContent !== text) {
    showTime($('break-clock'), text);
    document.title = left > 0 ? `Break ${text}` : 'Break is over';
  }
  if (left <= 0 && !rest.over) {
    rest.over = true;
    chime([660, 520, 660], 0.25);
    notify('Break is over', 'Sit down and start the next block.');
    $('break-what').textContent = 'Break is over. Sit down before you feel ready.';
    hoot.say('Break is over. Sit down!');
  }
}

function endBreak() {
  if (rest) {
    store.doc.breaks.push({ start: rest.start, end: Date.now(), plannedSec: rest.plannedSec });
    rest = null;
    save();
  }
  show('plan');
}

function saveReview() {
  meta.record.recall = $('recall').value.trim();
  save();
  takeBreak();
}

function nextIdea() {
  if (ui.special) ui.special = null; else ui.idea += 1;
  renderIdea();
}

/* ---------- parked thoughts ---------- */

function renderParked() {
  const open = store.doc.thoughts.filter((t) => !t.done);
  $('parked').replaceChildren(...(open.length ? [h('h2', {}, 'Thoughts you parked'), h('ul', { class: 'thoughts' }, open.map((t) => h('li', {},
    h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { t.done = e.target.checked; save(); } }), t.text))))] : []));
}

function addThought(text) {
  if (!text.trim()) return;
  store.doc.thoughts.push({ at: Date.now(), text: text.trim(), done: false });
  save();
}

function park() {
  $('thought-text').value = '';
  $('thought').returnValue = '';
  $('thought').showModal();
}

/* ---------- camera set-up ---------- */

const NAMES = { screen: 'Laptop', book: 'Book', away: 'Looking away', gone: 'No one here', phone: 'Phone', sleepy: 'Eyes closed' };

/** Opens the set-up dialog. Resolves true once saved. */
export async function calibrate() {
  const done = Promise.withResolvers();
  calibration = { step: 'loading', seen: {}, done, wasOff: camera.state !== 'on' };
  alarm.unlock();
  label.textContent = '';
  setStep('loading');
  $('calibrate').showModal();
  try {
    await camera.start();
    if (!calibration) return done.promise;
    openView($('cal-host'));
    setStep('screen');
  } catch (err) {
    if (calibration) { setStep('failed'); $('cal-text').textContent = err.message; }
  }
  return done.promise;
}

const STEPS = {
  loading: ['Starting the camera', 'Allow the camera if your browser asks. The first time takes a few seconds.', null],
  failed: ['The camera did not start', '', 'Try again'],
  screen: ['1 of 4: Look at your laptop screen', 'Sit the way you study. Press the button and read this text until you hear the sound, about 3 seconds.', 'I am looking at the screen'],
  book: ['2 of 4: Look at your book', 'Put the book where you keep it. Press the button, then read the book until you hear the sound. Do not look up before that.', 'Ready, 2 seconds to look down'],
  away: ['3 of 4: Now look away', 'Look where you look when you get distracted: the window, the door, the side of the room. Press the button and keep looking there until the sound.', 'Ready, 2 seconds to look away'],
  check: ['4 of 4: Test the alarm', 'The box must stay on your own face. Do the marked line. A sound tells you when it worked, then the next line is marked. Eyes closed and eyes only can fail with glasses or weak light. You can save without them.', 'Save'],
};
const UNCLEAR = {
  screen: 'I could not see your face clearly. Turn on a light in front of you, sit in the middle of the picture and try again.',
  book: 'I could not see you while you looked down. Tilt the laptop screen back a little, or move the laptop farther away, so your head and shoulders are in the picture. Then try again.',
  book2: 'I lose your face when you look at the book. Tilt the laptop screen back a little or move the laptop farther away. Then press Do it again.',
  book4: 'I still see you looking at the screen. Bend your head down to your book and read a few lines, until you hear the sound.',
  book3: 'Your book looks almost the same to me as the place where you look away. Press Do it again, and in step 3 look farther to the side.',
  away: 'That looked almost the same as your screen or book. Check that the green box is on your own face, not on something behind you. Then turn your head the way you really do when you drift, and try again.',
};

function setStep(step) {
  Object.assign(calibration, { step, faces: [], bodies: [], from: null, awayAt: null, ticks: new Set(), missed: [], atScreen: 0, rows: [] });
  $('cal-list').hidden = step !== 'check';
  const [title, text, button] = STEPS[step];
  $('cal-title').textContent = title;
  $('cal-text').textContent = text;
  $('cal-go').hidden = !button;
  $('cal-go').disabled = false;
  $('cal-go').textContent = button ?? '';
  $('cal-skip').hidden = step !== 'book' && step !== 'check';
  $('cal-skip').textContent = step === 'check' ? 'Do it again' : 'I only use the laptop';
  alarm.update(0, false);
}

function calibrationTick(now, sample) {
  const c = calibration;
  if (!sample || sample.stopped) return;
  if (c.step === 'check') {
    checkTick(c, now, sample);
    return;
  }
  showLook(sample, sample.faces > 1 ? `I see ${sample.faces} faces. The box must be on yours`
    : sample.face ? 'I can see you' : c.step === 'screen' ? 'I cannot see your face' : 'Face hidden, that is fine', sample.face || c.step !== 'screen');
  if (!c.from || now < c.from) return;
  if (sample.face) c.faces.push(sample);
  if (sample.body) c.bodies.push(sample.body);
  if (now - c.from < 3000) return;
  // Four looks a second for three seconds; trust a view that worked at least half the time.
  c.seen[c.step] = {
    face: c.faces.length >= 6 ? middle(c.faces, LOOK) : null,
    place: c.faces.length >= 6 ? middle(c.faces, ['x', 'y', 'size']) : null,
    body: c.bodies.length >= 6 ? middle(c.bodies) : null,
  };
  const { problem, calibration: result, oneZone } = fit(c.seen);
  if (problem) {
    const { step } = c;
    delete c.seen[step];
    chime([330, 330], 0.25);
    setStep(step);
    $('cal-text').textContent = UNCLEAR[problem];
    return;
  }
  chime([520, 780], 0.3);
  c.result = result;
  c.oneZone = oneZone;
  setStep({ screen: 'book', book: 'away', away: 'check' }[c.step]);
  if (c.step === 'check') { c.read = newReader({ calibration: result }); renderTicks(); }
}

/** The things to try in step 4, in order: [key, text, needed]. */
function tasks({ seen, oneZone, read }) {
  return [
    ['screen', 'Look at your screen for a second', true],
    ...(seen.book && !oneZone ? [['book', 'Look at your book until the sound', true]] : []),
    ['alarm', 'Look away until the alarm rings', true],
    ...(read.knowsShut ? [['sleepy', 'Head up, close your eyes until the alarm rings']] : []),
    ['eyes', 'Head still, look far to the side with only your eyes'],
  ];
}

function checkTick(c, now, sample) {
  const state = c.read(sample);
  const work = FOCUS.has(state);
  const task = tasks(c).find(([key]) => !c.ticks.has(key))?.[0];
  const asked = task === 'screen' || task === 'book';          // you were told to look at your work, so never ring
  showLook(sample, NAMES[state], work);
  c.awayAt = work || asked ? null : c.awayAt ?? now;
  alarm.update(now, c.awayAt !== null && now - c.awayAt > 1500);
  const seen = c.read.byEyes ? 'eyes' : state;
  c.steady = seen === c.lastSeen ? c.steady + 1 : 1;           // about a second of the same answer
  c.lastSeen = seen;
  const tick = (key) => {
    if (c.ticks.has(key)) return;
    c.ticks.add(key);
    if (work) chime([660, 880], 0.15);
  };
  if (c.steady >= 4 && work) tick(state);
  if (alarm.on && state !== 'sleepy') tick('alarm');
  if (alarm.on && c.steady >= 4 && (seen === 'eyes' || seen === 'sleepy')) tick(seen);
  c.rows = [...c.rows.slice(-239), [task ?? 'done', state, ...LOOK.map((k) => Math.round((sample[k] ?? 0) * 100) / 100)]];

  if (task === 'book') learnBook(c, state, sample);
  renderTicks();
}

/** Step 4 asks for the book, so here we know the right answer. Two seconds of a wrong one means the set-up needs a correction. */
function learnBook(c, state, sample) {
  const low = state === 'screen' && c.read.along >= 0.2 && sample.pitch <= c.seen.screen.face.pitch - 6;
  const wrong = low || !FOCUS.has(state);
  c.missed = wrong ? [...c.missed, { ...sample, low, along: c.read.along }] : [];
  c.atScreen = wrong ? 0 : c.atScreen + 1;
  if (c.atScreen === 40) $('cal-text').textContent = UNCLEAR.book4;
  if (c.missed.length !== 8) return;
  const lows = c.missed.filter((s) => s.low);
  if (lows.length >= 4) {
    c.result = { ...c.result, split: splitFor(lows.map((s) => s.along)) };
    c.read = newReader({ calibration: c.result });
    c.missed = [];
  } else {
    const looks = c.missed.filter((s) => s.face);
    const better = looks.length >= 5 ? relearnBook(c.seen, looks) : null;
    if (better) {
      Object.assign(c, { seen: better.seen, result: better.calibration, oneZone: better.oneZone, read: newReader({ calibration: better.calibration }) });
      c.missed = [];
    } else $('cal-text').textContent = UNCLEAR[looks.length >= 5 ? 'book3' : 'book2'];
  }
}

function renderTicks() {
  const { ticks } = calibration;
  const list = tasks(calibration);
  const now = list.find(([key]) => !ticks.has(key))?.[0];
  $('cal-list').replaceChildren(...list.map(([key, text]) => h('li', { class: ticks.has(key) ? 'done' : key === now ? 'now' : '' }, text)));
  $('cal-go').disabled = !list.every(([key, , needed]) => !needed || ticks.has(key));
}

function closeCalibration(saved) {
  if (!calibration) return;
  const { done, wasOff, result, seen, rows } = calibration;
  if (saved) store.doc.calibration = { ...result, at: Date.now() };
  if (rows?.length) store.doc.lastTest = { at: Date.now(), saved: !!saved, seen, rows };   // angles only, to see what went wrong
  if (saved || rows?.length) save();
  calibration = null;
  alarm.update(0, false);
  closeView();
  $('calibrate').close();
  if (wasOff && (!saved || ui.page !== 'study')) camera.stop();
  done.resolve(saved);
}

/* ---------- pages ---------- */

export function openPage(page) {
  ui.page = page;
  for (const b of document.querySelectorAll('[data-page]')) {
    if (b.dataset.page === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    $(`page-${b.dataset.page}`).hidden = b.dataset.page !== page;
  }
  if (page === 'report') renderReport($('page-report'), store.doc, CAUSES);
  if (page === 'setup') renderSetup($('page-setup'), store.doc, { save, calibrate, addSubject, testAlarm: () => alarm.test(), showHoot, paintPage, outfit: outfitFrom(store.doc.settings.outfit), wear, friend: friendFrom(store.doc.settings.friend), befriend, callMe, startup, startWithComputer, canHear, hearMusic, refresh: () => openPage('setup') });
  if (page === 'study' && ['welcome', 'plan'].includes(ui.stage)) show(ui.stage);
}

/* ---------- the floating Hoot of the desktop app ---------- */

let published = '';
let startup = null;            // does focusX start with the computer? null: it cannot, as in a browser

/** Tells the other window what to show. Called on every tick, sends only changes. */
function publish() {
  if (!desktop || !store.doc) return;
  const { stage } = ui;
  const studied = totals(store.doc.blocks.filter((b) => dayKey(b.start) === dayKey(Date.now()))).focused;
  const next = {
    stage, hoot: hoot.state, camera: camera.state, alarm: alarm.on && !calibration, paused: !!pausedFor, broken: store.broken,
    note: $('banner').hidden ? '' : $('banner').textContent,
    time: stage === 'focus' && !$('clock').classList.contains('covered') ? $('clock-text').textContent : stage === 'break' ? $('break-clock').textContent : '',
    startup, askStartup: startup === false && !store.doc.settings.askedStartup && !!(store.doc.settings.met || store.doc.blocks.length),
    music: ears?.music ?? null, playful: playful(), quake, marker: store.doc.settings.marker,
    today: studied ? `Today: ${duration(studied)} of real focus` : '',
    what: $('focus-what').textContent, status: $('status').lastElementChild.textContent,
    plan: stage === 'plan' ? {
      subjects: subjectChoices(), subjectId: ui.subjectId, lengths: lengthChoices(), minutes: ui.minutes, topic: $('topic').value,
      busy: starting, ready: !!store.doc.calibration,
    } : null,
    review: stage === 'review' ? {
      title: $('review-title').textContent, text: $('review-text').textContent, cause: meta.record.cause ?? null,
      causes: meta.record.distractions.length ? Object.entries(CAUSES).map(([value, label]) => ({ value, label })) : [],
    } : null,
    outfit: outfitFrom(store.doc.settings.outfit), friend: friendFrom(store.doc.settings.friend), you: store.doc.settings.you ?? '',
    rest: stage === 'break' ? { what: $('break-what').textContent, title: $('idea-title').textContent, icon: $('idea-title').dataset.icon, text: $('idea-text').textContent } : null,
  };
  const text = JSON.stringify(next);
  if (text === published) return;
  published = text;
  desktop.publish(next);
}

/** What you can press on the floating Hoot: [stage it belongs to, action]. */
const COMMANDS = {
  poke: ['plan', () => pokeHoot()],
  wear: [null, ({ slot, item }) => wear(slot, item)],
  met: ['welcome', () => meet()],
  startup: [null, (on) => startWithComputer(on)],
  friend: [null, (change) => befriend(change)],
  you: [null, (you) => callMe(you)],
  played: [null, (kind) => played(kind)],
  pick: ['plan', ({ subjectId = ui.subjectId, minutes = ui.minutes }) => { Object.assign(ui, { subjectId, minutes }); renderPlan(); }],
  topic: ['plan', (text) => { $('topic').value = text; }],
  subject: ['plan', ({ name, exam }) => { ui.subjectId = addSubject(name, exam).id; $('add-subject').hidden = true; renderPlan(); }],
  start: ['plan', ({ camera: withCamera }) => start(withCamera, true)],
  pause: ['focus', () => togglePause()],
  park: ['focus', (text) => addThought(text)],
  end: ['focus', () => finish()],
  cause: ['review', (cause) => { meta.record.cause = cause; }],
  review: ['review', (text) => { $('recall').value = text; saveReview(); }],
  idea: ['break', () => nextIdea()],
  next: ['break', () => endBreak()],
  page: [null, (page) => { if (ui.stage !== 'focus' || page === 'study') openPage(page); }],
  hidden: [null, () => closeCalibration(false)],
  reload: [null, () => location.reload()],
  awake: ['plan', () => sayHello()],
  leave: [null, async () => {
    finish();
    closeCalibration(false);
    camera.stop();
    if (soon) { clearTimeout(soon); save(); }
    await store.saving;
    desktop.left();
  }],
};

/** Your friend appears when you turn on the computer. The computer keeps the answer, the log only that you were asked. */
async function startWithComputer(on) {
  store.doc.settings.askedStartup = true;
  save();
  startup = await desktop.startup(on);
  publish();
}

async function connectDesktop() {
  document.documentElement.classList.add('desktop');
  startup = await desktop.startup();
  ears = new Ears(desktop, () => { groove(); dressHoot(Date.now()); publish(); });
  hearMusic();
  desktop.onCommand(({ name, value }) => {
    const [stage, act] = COMMANDS[name] ?? [];
    if (!act || (stage && stage !== ui.stage)) return;      // the other window was a moment behind
    act(value);
    publish();
  });
}

function wire() {
  document.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => openPage(b.dataset.page)));
  $('start').onclick = () => start(true);
  $('start-nocam').onclick = () => start(false);
  $('add-subject').onsubmit = (e) => {
    e.preventDefault();
    const { name, exam } = e.target.elements;
    if (!name.value.trim()) return;
    ui.subjectId = addSubject(name.value, exam.value).id;
    e.target.reset();
    e.target.hidden = true;
    renderPlan();
    $('topic').focus();
  };
  $('washroom').onclick = togglePause;
  $('park').onclick = park;
  $('show-camera').onclick = () => {
    if (view.isConnected) return closeView();
    openView($('focus-host'));
    $('show-camera').setAttribute('aria-expanded', 'true');
    $('show-camera').textContent = 'Hide camera';
  };
  $('end').onclick = finish;
  $('clock').onclick = () => $('clock').classList.toggle('covered');
  $('review-form').onsubmit = (e) => {
    e.preventDefault();
    saveReview();
  };
  $('idea-more').onclick = nextIdea;
  $('next').onclick = endBreak;
  $('thought').addEventListener('close', () => {
    if ($('thought').returnValue === 'save') addThought($('thought-text').value);
  });
  $('cal-go').onclick = () => {
    if (calibration.step === 'failed') { const { done } = calibration; calibration = null; $('calibrate').close(); calibrate().then(done.resolve); return; }
    if (calibration.step === 'check') return closeCalibration(true);
    calibration.from = Date.now() + (calibration.step === 'screen' ? 300 : 2000);
    $('cal-go').disabled = true;
    $('cal-go').textContent = 'Keep looking until the sound…';
  };
  $('cal-skip').onclick = () => {
    if (calibration.step === 'check') { calibration.seen = {}; setStep('screen'); } else { delete calibration.seen.book; setStep('away'); }
  };
  $('cal-close').onclick = () => closeCalibration(false);
  $('calibrate').addEventListener('cancel', (e) => { e.preventDefault(); closeCalibration(false); });
  document.addEventListener('visibilitychange', () => { if (block) keepScreenOn(true); });
  document.addEventListener('keydown', (e) => {
    if (!block || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
    const act = { w: togglePause, p: park, h: () => $('clock').click() }[e.key.toLowerCase()];
    if (act) { e.preventDefault(); act(); }
  });
}

try {
  await loadLog();
  paintPage();
  showHoot();
  wire();
  if (desktop) await connectDesktop();
  show(isNew(store.doc) ? 'welcome' : 'plan');
} catch (err) {
  banner(`Could not open your study log. ${err.message}`);
}
