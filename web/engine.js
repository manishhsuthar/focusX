// The honest clock: a block only fills up with time you really spent on the work.
// Pure logic, driven by tick(), so it can be tested without a camera.

export const FOCUS = new Set(['screen', 'book', 'timer']);
export const NEUTRAL = new Set(['washroom', 'off']);   // neither focus nor distraction
export const isDistraction = (s) => !FOCUS.has(s) && !NEUTRAL.has(s);

const GAP_SEC = 10;          // no ticks for this long means the laptop slept
const RETURN_SEC = 1.5;      // focus must last this long to end a distraction
const SURE_SEC = 0.9;        // and this long to cancel the countdown to one, so a flicker does not
const CAP = 1.6;             // a 25 min block never drags on past 40 min

export class Block {
  constructor({ plannedSec, graceSec = 4, startedAt }) {
    Object.assign(this, { plannedSec, graceSec, startedAt });
    this.last = startedAt;
    this.elapsed = 0;                 // everything, in seconds
    this.time = {};                   // seconds per state
    this.segments = [];               // [from, to, state]
    this.distractions = [];           // { at, sec, kind }
    this.streak = 0;
    this.bestStreak = 0;
    this.lastFocus = 'screen';
    this.held = [];                   // time not yet judged: [seconds, state]
    this.mode = 'focus';              // focus | glance | distracted | returning
    this.steady = 0;                  // seconds of focus in a row during a glance
    this.done = false;
  }

  get focusedSec() { return [...FOCUS].reduce((n, s) => n + (this.time[s] || 0), 0); }
  get neutralSec() { return [...NEUTRAL].reduce((n, s) => n + (this.time[s] || 0), 0); }
  get awaySec() { return this.elapsed - this.focusedSec - this.neutralSec - this.heldSec; }
  get heldSec() { return this.held.reduce((n, [d]) => n + d, 0); }
  get seatSec() { return this.focusedSec + this.awaySec; }
  get score() { return this.seatSec > 0 ? this.focusedSec / this.seatSec : 1; }

  #add(sec, state) {
    if (sec <= 0) return;
    const from = this.segments.length ? this.segments.at(-1)[1] : 0;
    this.time[state] = (this.time[state] || 0) + sec;
    const prev = this.segments.at(-1);
    if (prev && prev[2] === state) prev[1] += sec;
    else this.segments.push([from, from + sec, state]);
    if (FOCUS.has(state)) {
      this.streak += sec;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
    }
  }

  #release(asState) {
    for (const [sec, state] of this.held) this.#add(sec, asState ?? state);
    this.held = [];
  }

  #closeDistraction() {
    const d = this.distractions.at(-1);
    this.mode = 'focus';
    return { type: 'returned', sec: d.sec, kind: d.kind };
  }

  tick(now, state) {
    if (this.done) return [];
    const events = [];
    const dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (dt > GAP_SEC) {               // laptop slept or the tab was frozen
      this.#settle();
      this.elapsed += dt;
      this.#add(dt, 'off');
      this.streak = 0;
      return events;
    }
    this.elapsed += dt;

    if (NEUTRAL.has(state)) {
      if (this.mode !== 'focus') this.#settle();
      this.#add(dt, state);
      return events;
    }

    const focus = FOCUS.has(state);
    if (focus) this.lastFocus = state;

    if (this.mode === 'focus') {
      if (focus) this.#add(dt, state);
      else { this.mode = 'glance'; this.held = [[dt, state]]; this.steady = 0; }
    } else if (this.mode === 'glance') {
      this.held.push([dt, state]);
      this.steady = focus ? this.steady + dt : 0;
      if (this.steady >= SURE_SEC) {  // back within the grace time: a glance is fine
        this.#release(this.lastFocus);
        this.mode = 'focus';
      }
    } else if (this.mode === 'distracted') {
      const d = this.distractions.at(-1);
      if (focus) { this.mode = 'returning'; this.held = [[dt, state]]; }
      else { d.sec += dt; this.#add(dt, state); }
    } else if (this.mode === 'returning') {
      if (focus) this.held.push([dt, state]);
      else {                          // only a flicker: still distracted
        const d = this.distractions.at(-1);
        d.sec += this.heldSec + dt;
        this.#release(state);
        this.#add(dt, state);
        this.mode = 'distracted';
      }
    }

    if (this.mode === 'glance' && !focus && this.heldSec >= this.graceSec) {
      const kind = this.#mainState();
      const sec = this.heldSec;
      this.streak = 0;
      this.distractions.push({ at: this.elapsed - sec, sec, kind });
      this.#release();
      this.mode = 'distracted';
      events.push({ type: 'distracted', kind });
    }
    if (this.mode === 'returning' && this.heldSec >= RETURN_SEC) {
      this.#release();
      events.push(this.#closeDistraction());
    }

    if (this.focusedSec >= this.plannedSec) events.push(this.#finish(false));
    else if (this.seatSec >= this.plannedSec * CAP) events.push(this.#finish(true));
    return events;
  }

  #mainState() {
    const sum = {};
    for (const [sec, s] of this.held) if (!FOCUS.has(s)) sum[s] = (sum[s] || 0) + sec;
    return Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0];
  }

  /** Judge any held time now: glances and returns count as focus. */
  #settle() {
    if (this.mode === 'glance') this.#release(this.lastFocus);
    else this.#release();
    this.mode = 'focus';
  }

  #finish(capped) {
    this.#settle();
    this.done = true;
    this.capped = capped;
    return { type: 'complete', capped };
  }

  end() { if (!this.done) this.#finish(false); }

  toJSON() {
    const r = (n) => Math.round(n * 10) / 10;
    return {
      plannedSec: this.plannedSec,
      start: this.startedAt,
      end: this.last,
      focusedSec: r(this.focusedSec),
      awaySec: r(this.awaySec),
      time: Object.fromEntries(Object.entries(this.time).map(([k, v]) => [k, r(v)])),
      bestStreak: r(this.bestStreak),
      segments: this.segments.map(([a, b, s]) => [r(a), r(b), s]),
      distractions: this.distractions.map(({ at, sec, kind }) => ({ at: r(at), sec: r(sec), kind })),
      capped: !!this.capped,
    };
  }
}

/** Length to suggest next, in minutes: easier after a rough block, longer after a good one, short late at night. */
export function suggestLength(lastBlock, late = false) {
  if (late) return Math.min(25, suggestLength(lastBlock));
  if (!lastBlock) return 25;
  const planned = Math.round(lastBlock.plannedSec / 60);
  const seat = lastBlock.focusedSec + lastBlock.awaySec;
  const score = seat ? lastBlock.focusedSec / seat : 0;
  const finished = lastBlock.focusedSec >= lastBlock.plannedSec - 1;
  if (lastBlock.capped || score < 0.6) return Math.max(10, planned - 5);
  if (finished && score >= 0.85) return Math.min(50, planned + 5);
  return planned;
}
