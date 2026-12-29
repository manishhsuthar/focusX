// What Hoot wears, and what the day does to him. Pure logic: hoot.js draws it, wardrobe.js lets you choose.
import { daysUntil } from './stats.js';

/** Colours of the coat. "natural" is the character's own, and "hue-0" to "hue-360" are mixed with the slider. */
export const COLOURS = { blue: '#5468bd', brown: '#9a6b43', green: '#3f9a76', pink: '#d9719f', snow: '#d3dcec', purple: '#8562c4', orange: '#e08a3c', red: '#c64d52', night: '#3a4260' };

export const WARDROBE = {
  colour: { name: 'Colour', items: { natural: 'Natural', blue: 'Blue', brown: 'Brown', green: 'Green', pink: 'Pink', snow: 'Snowy', purple: 'Purple', orange: 'Orange', red: 'Red', night: 'Night' } },
  head: {
    name: 'On the head',
    items: {
      auto: 'By the day', none: 'Nothing', cap: 'Cap', beanie: 'Beanie', grad: 'Graduation cap', headphones: 'Headphones', crown: 'Crown', santa: 'Santa hat', party: 'Party hat', nightcap: 'Nightcap',
    },
  },
  eyes: { name: 'Glasses', items: { none: 'None', round: 'Round', square: 'Square', sun: 'Sunglasses' } },
  neck: { name: 'Around the neck', items: { auto: 'By the day', none: 'Nothing', scarf: 'Red scarf', striped: 'Striped scarf', bow: 'Bow tie' } },
};
export const OUTFIT = { colour: 'natural', head: 'auto', eyes: 'none', neck: 'auto' };

const isHue = (colour) => /^hue-\d{1,3}$/.test(colour) && Number(colour.slice(4)) <= 360;

/** Your choices, with anything missing or unknown put back to normal. */
export const outfitFrom = (saved) => Object.fromEntries(Object.entries(OUTFIT)
  .map(([slot, usual]) => [slot, Object.hasOwn(WARDROBE[slot].items, saved?.[slot]) || (slot === 'colour' && isHue(saved?.colour)) ? saved[slot] : usual]));

export function partOfDay(now) {
  const hour = new Date(now).getHours();
  return hour < 5 || hour >= 21 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

export function isLate(now) {
  const hour = new Date(now).getHours();
  return hour >= 23 || hour < 4;
}

/** 25 December is 1225. */
const dateNumber = (now) => (new Date(now).getMonth() + 1) * 100 + new Date(now).getDate();

export function holiday(now) {
  const day = dateNumber(now);
  return day === 1231 || day === 101 ? 'newyear' : day >= 1215 ? 'christmas' : null;
}

/** The next exam as { name, days }, or null. */
export function nextExam(subjects, now) {
  return subjects.filter((s) => s.exam && !s.archived).map((s) => ({ name: s.name, days: daysUntil(s.exam, now) }))
    .filter((e) => e.days >= 0).sort((a, b) => a.days - b.days)[0] ?? null;
}

/** What he wears right now. "By the day" follows the music first, then exams, holidays and the hour. */
export function lookFor(outfit, now, { exam = null, asleep = false, studying = false, music = false } = {}) {
  const feast = holiday(now);
  const part = partOfDay(now);
  const byDay = {
    head: music ? 'headphones' : exam?.days === 0 ? 'grad' : feast === 'christmas' ? 'santa' : feast === 'newyear' ? 'party' : part === 'night' && asleep ? 'nightcap' : 'none',
    neck: feast ? 'scarf' : 'none',
  };
  const { colour, head, eyes, neck } = outfit;
  return {
    colour, eyes, head: head === 'auto' ? byDay.head : head, neck: neck === 'auto' ? byDay.neck : neck,
    sky: part === 'afternoon' ? 'none' : part, snow: feast === 'christmas' && !studying ? 'on' : 'none',     // nothing moves around him while you study
  };
}

const HELLO = {
  morning: ['Good morning', 'Hardest topic first.'], afternoon: ['Good afternoon', 'Ready for a block?'], evening: ['Good evening', 'Time to revise.'], night: ['Hello', 'One calm block?'],
};

/** you: your name, if you gave one. */
export function greeting(now, exam, you = '') {
  const to = (hello) => `${hello}${you ? `, ${you}` : ''}!`;
  if (exam?.days === 0) return `${exam.name} exam today. You are ready!`;
  if (isLate(now)) return 'It is late. Sleep helps you remember.';
  if (exam?.days === 1) return `${exam.name} exam tomorrow. Revise, then sleep early.`;
  if (dateNumber(now) === 1225) return to('Merry Christmas');
  if (dateNumber(now) === 101) return to('Happy New Year');
  const [hello, tip] = HELLO[partOfDay(now)];
  return `${to(hello)} ${tip}` + (exam && exam.days <= 14 ? ` ${exam.days} days to ${exam.name}.` : '');
}
