// The things you hold: where to look for them, when to believe an answer, and what your friend says about them.
// Pure logic, so it can be tested without a camera. held-worker.js does the recognising.

export const SURE = 0.6;         // below this it is a guess, and a guess is not worth a remark
const AGREE = 2;                 // the same answer this many times …
const WITHIN = 7;                // … in this many seconds
const PUT_DOWN = 8;              // not seen for this long: you put it down
const CUT = 2.6;                 // how much of the picture to cut out, in hand sizes: the thing is bigger than the hand
const HAND = 2.3;                // a hand is this many times as long as from the wrist to the first knuckle
const PLAY = { any: 4, same: 25 };
const STUDY = { any: 120, same: 1200 };   // while you study, your friend must not become the distraction
const [WRIST, PINKY, INDEX] = [[15, 16], [17, 18], [19, 20]];

const middle = (a, b) => (a + b) / 2;

/**
 * Squares of the picture that have a hand in them, each { x, y, size } in picture heights.
 * hands are lists of points from the hand finder. body is the list from the body tracker; it still knows
 * where your hand is when a big thing hides the palm.
 */
export function handSquares(hands, body, aspect) {
  const found = hands.map((points) => {
    const xs = points.map((p) => p.x * aspect), ys = points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { x: middle(x0, x1), y: middle(y0, y1), size: Math.max(x1 - x0, y1 - y0) };
  });
  for (const side of body ? [0, 1] : []) {
    const [wrist, pinky, index] = [WRIST, PINKY, INDEX].map((pair) => body[pair[side]]);
    if (!(wrist.visibility >= 0.5 && index.visibility >= 0.5)) continue;
    const hand = { x: middle(pinky.x, index.x) * aspect, y: middle(pinky.y, index.y), size: HAND * Math.hypot((wrist.x - index.x) * aspect, wrist.y - index.y) };
    const inside = hand.x > 0 && hand.x < aspect && hand.y > 0 && hand.y < 1;
    if (inside && hand.size > 0.04 && !found.some((f) => Math.hypot(f.x - hand.x, f.y - hand.y) < Math.max(f.size, hand.size) * 0.7)) found.push(hand);
  }
  return found.map(({ x, y, size }) => ({ x: x - (size * CUT) / 2, y: y - (size * CUT) / 2, size: size * CUT }));
}

/** Decides when a recognised thing deserves a remark. */
export class Held {
  constructor() {
    this.answers = [];
    this.seen = {};              // when each thing was last in your hand
    this.told = {};              // when each thing got its last remark
    this.last = -Infinity;
  }

  /** answer: { name, sure } or undefined when nothing was checked. t in seconds. Returns the name of a thing, or null. */
  read(answer, t, studying) {
    if (!answer) return null;
    this.answers = [...this.answers.filter((a) => t - a.t < WITHIN), { ...answer, t }];
    const { name } = answer;
    if (!REMARKS[name] || this.answers.filter((a) => a.name === name && a.sure >= SURE).length < AGREE || answer.sure < SURE) return null;
    const stillThere = t - (this.seen[name] ?? -Infinity) < PUT_DOWN;
    this.seen[name] = t;
    const wait = studying ? STUDY : PLAY;
    if (stillThere || t - this.last < wait.any || t - (this.told[name] ?? -Infinity) < wait.same) return null;
    this.last = this.told[name] = t;
    return name;
  }
}

export const REMARKS = {
  phone: ['A phone! Face down and far away, please.', 'It can wait until the break. You cannot win against a phone, so hide it.'],
  calculator: ['A calculator! Guess the answer first, then check it.', 'It knows the numbers. You know the method.'],
  money: ['Money! Keep it for a treat after the exam.', 'Are you paying me to study with you?'],
  earbuds: ['Earbuds! Music without words is best for studying.', 'What are we listening to?'],
  headphones: ['Headphones on, world off. I like it.', 'Music without words, please. I sing along.'],
  mouse: ['Is that mouse working or playing?', 'Click less, read more!'],
  watch: ['Nice watch! But I count the time. You study.', 'Do not look at the time. I tell you when it is over.'],
  pen: ['A pen! Write one line about what you just read.', 'That pen wants to write, not to dance.'],
  bottle: ['Water! Good idea. Drink some.', 'A sip for you, a sip for your brain.'],
  cup: ['Mmm, what are we drinking?', 'Careful, not on the notes!'],
  book: ['Ooh, a book. Read me one line!', 'That one looks clever. Like you.'],
  food: ['A snack! Did you bring one for me?', 'Eat, then wash your hands. Books hate crumbs.'],
  remote: ['The remote? I checked. Nothing good is on.'],
  gamepad: ['After the exam I want to be player two.', 'Pause the game. Press start on the book.'],
  keys: ['Keys? Where are we going?'],
  glasses: ['Glasses! Now you look as clever as me.'],
  toy: ['A toy! Keep it for the break, champion.', 'Show me the trick in the break!'],
};

const OWN = {
  owl: { mouse: 'A mouse! Oh. Not the tasty kind.', watch: 'Nice watch! Mine only shows night.' },
  cat: { mouse: 'A mouse! Can I chase it?', keys: 'Shiny! Push them off the table?' },
  dog: { food: 'Are you going to finish that?', toy: 'Throw it! Throw it!' },
  fox: { mouse: 'A mouse! I saw it first.', food: 'Look over there! … Is it still yours?' },
  panda: { food: 'Is that bamboo?', pen: 'Is that bamboo? Oh, a pen. Write something!' },
  bunny: { food: 'Is that a carrot?', watch: 'A watch! I am late, I am late!' },
  penguin: { bottle: 'Is it ice cold? That is how I like it.', cup: 'Hot? No thanks. Cheers!' },
  robot: { calculator: 'A calculator! That is my little cousin.', phone: 'A phone. We are not friends. Put it away.' },
};

/** What your friend says. n counts how often this thing was shown, so the lines take turns. */
export function remark(name, kind, n = 0) {
  const lines = [OWN[kind]?.[name], ...REMARKS[name]].filter(Boolean);
  return lines[n % lines.length];
}

/** Things that belong on a study desk get no remark while you work with them. */
export function worthSaying(name, studying, state, watchPhone) {
  if (!studying) return true;
  if (name === 'book') return false;
  if (name === 'pen') return state === 'screen';      // pen and book: that is writing. Pen and laptop: that is playing
  return name !== 'phone' || watchPhone;
}
