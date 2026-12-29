// Subjects and settings page.
import { choices, h } from './dom.js';
import { friendPicker, wardrobe, yourName } from './wardrobe.js';

export function renderSetup(page, doc, { save, calibrate, addSubject, testAlarm, showHoot, paintPage, outfit, wear, friend, befriend, callMe, startup, startWithComputer, canHear, hearMusic, refresh }) {
  const s = doc.settings;
  const change = (obj, key, parse = (v) => v) => (e) => { obj[key] = parse(e.target.type === 'checkbox' ? e.target.checked : e.target.value); save(); };
  const number = (key, min, max) => h('input', {
    type: 'number', min, max, value: s[key], 'aria-label': key,
    onchange: (e) => { s[key] = Math.max(min, Math.min(max, Math.round(+e.target.value) || min)); e.target.value = s[key]; save(); },
  });
  const setting = (title, note, control) => h('label', { class: 'setting' }, h('span', {}, title, note && h('small', {}, note)), control);

  const rows = doc.subjects.filter((x) => !x.archived).map((x) => h('tr', {},
    h('td', {}, h('input', { value: x.name, maxLength: 40, 'aria-label': 'Subject name', onchange: (e) => { x.name = e.target.value.trim() || x.name; e.target.value = x.name; save(); } })),
    h('td', {}, h('input', { type: 'date', value: x.exam ?? '', 'aria-label': `Exam date for ${x.name}`, onchange: change(x, 'exam', (v) => v || null) })),
    h('td', {}, h('input', { type: 'number', min: 0, max: 900, step: 15, value: x.goalMin, style: 'width:92px', 'aria-label': `Daily goal in minutes for ${x.name}`, onchange: change(x, 'goalMin', (v) => Math.max(0, +v || 0)) })),
    h('td', {}, h('button', { class: 'quiet', 'data-icon': 'remove', onclick: () => { x.archived = true; save(); refresh(); } }, 'Remove'))));

  const form = h('form', { class: 'inline', onsubmit: (e) => {
    e.preventDefault();
    const { name, exam } = e.target.elements;
    if (name.value.trim()) { addSubject(name.value, exam.value); refresh(); }
  } }, h('label', {}, 'Subject', h('input', { name: 'name', required: true, maxLength: 40, autocomplete: 'off' })),
  h('label', {}, 'Exam date', h('input', { name: 'exam', type: 'date' })), h('button', { class: 'main', 'data-icon': 'add' }, 'Add subject'));

  const colours = (key, name, options) => {
    const box = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': name });
    choices(box, options, s[key], (v) => { s[key] = v; save(); paintPage(); });
    return h('div', { class: 'shelf' }, h('p', { class: 'soft' }, name), box);
  };
  const pen = (value, label, colour) => ({ value, label: h('span', {}, h('i', { class: 'swatch', style: `background:${colour}` }), label) });

  const picker = friendPicker(friend, (change) => picker.set(befriend(change)));

  page.replaceChildren(
    h('section', { class: 'group' }, h('h1', {}, 'Subjects'),
      rows.length ? h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Exam date', 'Daily goal (min)', ''].map((t) => h('th', {}, t)))), h('tbody', {}, rows))) : null,
      form, h('p', { class: 'hint' }, 'Removing a subject keeps its past study time in the report.')),
    h('section', { class: 'group' }, h('h1', {}, 'Your study friend'), picker.cards, h('div', { class: 'inline' }, picker.name, yourName(s.you ?? '', callMe)),
      wardrobe(outfit, wear, { size: friend.size, resize: (size) => befriend({ size }) }),
      h('p', { class: 'hint' }, '"By the day" follows the calendar: a red scarf and a Santa hat at Christmas, a graduation cap on exam day, a nightcap when your friend sleeps at night.')),
    h('section', { class: 'group' }, h('h1', {}, 'Paper and pen'),
      colours('theme', 'Page', [{ value: 'auto', label: 'Like my computer' }, { value: 'paper', label: 'Squared paper' }, { value: 'board', label: 'Blackboard' }]),
      colours('marker', 'Highlighter', [pen('sun', 'Yellow', '#ffce3a'), pen('pink', 'Pink', '#ff9ebb'), pen('mint', 'Mint', '#7fe0b0'), pen('orange', 'Orange', '#ffa95c')])),
    h('section', {}, h('h1', { style: 'margin-bottom:16px' }, 'Settings'),
      h('div', { class: 'setting' }, h('span', {}, 'Camera set-up', h('small', {}, doc.calibration
        ? `Last done ${new Date(doc.calibration.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Redo it when you move your laptop, book or chair.`
        : 'Teaches focusX where your screen and your book are.')),
      h('button', { 'data-icon': 'scan', onclick: async () => { if (await calibrate()) refresh(); } }, doc.calibration ? 'Set up again' : 'Set up camera')),
      startup === null ? null : setting('Appear when I turn on my computer', 'After you log in, your friend is there by itself and waits for you. The camera stays off until you start.',
        h('input', { type: 'checkbox', checked: startup, onchange: (e) => startWithComputer(e.target.checked) })),
      setting('How strict', 'Relaxed allows bigger head movements before it counts as looking away.',
        h('select', { onchange: change(s, 'level') }, ['relaxed', 'normal', 'strict'].map((v) => h('option', { value: v, selected: s.level === v }, v[0].toUpperCase() + v.slice(1))))),
      setting('Glance time (seconds)', 'Looking up for less than this is normal. After this the alarm starts.', number('graceSec', 2, 20)),
      setting('Watch for a phone', 'Stops the clock when a phone shows up in the camera. Turn it off if it mistakes something else for a phone.',
        h('input', { type: 'checkbox', checked: s.watchPhone, onchange: change(s, 'watchPhone') })),
      setting('Talk about things in my hand', 'Your friend knows a calculator, money, earbuds, a mouse, a watch, a pen and more. The pictures never leave this computer.',
        h('input', { type: 'checkbox', checked: s.things, onchange: change(s, 'things') })),
      canHear ? setting('Dance to my music', 'Your friend hears the beat of what this computer plays, never the microphone, and keeps none of it. While you study it only nods. On Linux your desktop may show its microphone sign then.',
        h('input', { type: 'checkbox', checked: s.dance, onchange: (e) => { s.dance = e.target.checked; save(); hearMusic(); } })) : null,
      setting('Alarm when you look away', 'Repeats until you look back. Loud gets louder the longer you are away.',
        h('select', { onchange: change(s, 'alarm') }, Object.entries({ loud: 'Loud', soft: 'Soft', off: 'Off' }).map(([v, name]) => h('option', { value: v, selected: s.alarm === v }, name)))),
      h('div', { class: 'setting' }, h('span', {}, 'Hear the alarm', h('small', {}, 'Set your laptop volume so you cannot ignore it.')), h('button', { 'data-icon': 'sound', onclick: testAlarm }, 'Test alarm')),
      setting('How lively your friend is', 'Calm: only watches you while you study, and plays in breaks.',
        h('select', { onchange: (e) => { s.buddy = e.target.value; save(); showHoot(); } }, Object.entries({ on: 'Reacts to me', calm: 'Calm', off: 'Hidden' }).map(([v, name]) => h('option', { value: v, selected: s.buddy === v }, name)))),
      setting('Short break (minutes)', null, number('breakMin', 2, 30)),
      setting('Long break (minutes)', null, number('longBreakMin', 5, 60)),
      setting('Long break after how many blocks', null, number('longEvery', 2, 10))),
  );
}
