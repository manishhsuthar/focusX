// How Hoot moves. He hangs from your hand like a real thing, flies when you throw him, bounces, rolls and stands up again
// like a roly-poly toy, because his weight sits low in his belly. Pure maths in pixels and seconds, so it can be tested
// without a screen. y grows downwards, angle 0 is upright and grows clockwise.

export const GRAVITY = 2600;
const STEP = 1 / 240;            // fixed small steps, so a slow screen gives the same flight as a fast one
const HAND = 60;                 // how tightly he follows your hand
const SWING = 0.35;              // how much of a sideways pull he feels; all of it would spin him around at every move
const THROW = 450;               // px/s. Slower than this he is put down, faster he is thrown
const BOUNCE = 0.47;
const LONGEST = 7;               // seconds in the air at most
const DIZZY_TURN = 5 * Math.PI;
const SHAKES = 4;                // changes of direction within SHAKE_TIME that make him dizzy
const SHAKE_TIME = 1.4;

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const upright = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));     // the short way back to 0
const turn = ([x, y], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];

/** size is the width of the drawing, which is 238 units wide. His centre of mass is at (100, 150) in the drawing. */
export class Flyer {
  constructor({ x, y, size = 128 }) {
    const unit = size / 238;
    Object.assign(this, { x, y, vx: 0, vy: 0, angle: 0, spin: 0 });
    this.halfWidth = 74 * unit;
    this.halfHeight = 86 * unit;
    this.belly = 36 * unit;                                             // from the centre of mass up to the middle of his body
    this.inertia = (this.halfWidth ** 2 + this.halfHeight ** 2) / 4;
    this.feet = this.halfHeight - this.belly;                           // from the centre of mass down to his feet
    this.squash = 0; this.squashSpeed = 0;
    this.loose = 0; this.looseSpeed = 0;                                // scarf ends, pompoms and tassels
    this.eyes = [0, 0];
    this.push = [0, GRAVITY];                                           // what he feels: gravity minus his own acceleration
    this.mode = 'rest';                                                 // rest | held | settle | fly
    this.rest = 0; this.age = 0; this.turned = 0; this.hits = []; this.flips = []; this.dizzy = false;
  }

  /** You took hold of him at this point of the screen. */
  grab(px, py) {
    this.mode = 'held';
    this.grip = turn([px - this.x, py - this.y], -this.angle);          // where your hand is on his body
    this.hand = [px, py];
    this.pin = [px, py];
    this.pinSpeed = [0, 0];
  }

  move(px, py) { this.hand = [px, py]; }

  /** area is what he may fly in, room is where his centre of mass may come to rest. calm: never throw. */
  drop({ area, room, calm = false }) {
    this.area = area; this.room = room;
    const [vx, vy] = this.pinSpeed;
    this.start(!calm && Math.hypot(vx, vy) > THROW ? 'fly' : 'settle');
    if (this.mode === 'settle') this.spot = [this.hand[0] - this.grip[0], this.hand[1] - this.grip[1]];      // right under your hand, not where the swing had him
    return this.mode;
  }

  /** The laptop shook: he hops and tumbles where he stands. power is about 0.3 to 1. */
  jolt({ power, dir = 1, area, home }) {
    this.area = { ...area, floor: home.y + this.feet };
    this.room = { left: home.x, right: home.x, top: home.y, bottom: home.y };
    this.start('fly');
    this.vx += dir * 420 * power;
    this.vy -= 760 * power;
    this.spin += dir * 9 * power;
  }

  start(mode) {
    this.mode = mode;
    this.age = 0;
    if (mode === 'settle') { this.vx = this.vy = 0; this.angle = upright(this.angle); this.spot = [this.x, this.y]; }
  }

  /** Moves time forward and says whether he is still moving. */
  step(dt) {
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP && this.mode !== 'rest') { this.rest -= STEP; this.#tick(STEP); }
    return this.mode !== 'rest';
  }

  #tick(dt) {
    this.age += dt;
    const before = [this.vx, this.vy];
    if (this.mode === 'held') this.#hang(dt);
    else if (this.mode === 'settle') this.#settle(dt);
    else this.#fly(dt);
    if (this.mode !== 'held') this.push = [-(this.vx - before[0]) / dt, GRAVITY - (this.vy - before[1]) / dt];
    this.turned += Math.abs(this.spin) * dt;
    if (this.turned > DIZZY_TURN) this.dizzy = true;
    this.#wobble(dt);
  }

  #hang(dt) {
    // The hand moves in jumps, once per mouse message. A stiff spring turns that into a smooth pull.
    const pull = [0, 1].map((i) => clamp(HAND ** 2 * (this.hand[i] - this.pin[i]) - 2 * HAND * this.pinSpeed[i], -26000, 26000));
    const was = Math.sign(this.pinSpeed[0]);
    for (const i of [0, 1]) { this.pinSpeed[i] += pull[i] * dt; this.pin[i] += this.pinSpeed[i] * dt; }
    if (Math.abs(this.pinSpeed[0]) > 260 && was && Math.sign(this.pinSpeed[0]) !== this.side) {
      if (this.side) this.flips.push(this.age);
      this.side = Math.sign(this.pinSpeed[0]);
      this.flips = this.flips.filter((t) => this.age - t < SHAKE_TIME);
      if (this.flips.length >= SHAKES) this.dizzy = true;
    }
    // A stiff body hanging from one point, in a world that moves with your hand.
    this.push = [-pull[0] * SWING, GRAVITY - pull[1] * SWING];
    const arm = turn(this.grip, this.angle).map((v) => -v);             // from your hand to his centre of mass
    const torque = arm[0] * this.push[1] - arm[1] * this.push[0];
    this.spin += (torque / (this.inertia + arm[0] ** 2 + arm[1] ** 2) - 5.5 * this.spin) * dt;
    this.angle += this.spin * dt;
    const [ax, ay] = turn(this.grip, this.angle).map((v) => -v);
    this.x = this.pin[0] + ax;
    this.y = this.pin[1] + ay;
    this.vx = this.pinSpeed[0] - this.spin * ay;
    this.vy = this.pinSpeed[1] + this.spin * ax;
  }

  /** Put down gently: he straightens up where he is, inside the screen. */
  #settle(dt) {
    const spring = (value, speed, target, k) => (k * k * (target - value) - 1.6 * k * speed) * dt;
    const { left, right, top, bottom } = this.room;
    const goal = [clamp(this.spot[0], left, right), clamp(this.spot[1], top, bottom)];
    this.vx += spring(this.x, this.vx, goal[0], 14);
    this.vy += spring(this.y, this.vy, goal[1], 14);
    this.spin += spring(this.angle, this.spin, 0, 13);
    this.x += this.vx * dt; this.y += this.vy * dt; this.angle += this.spin * dt;
    const off = Math.hypot(this.x - goal[0], this.y - goal[1]);
    if ((off < 0.5 && Math.abs(this.angle) < 0.02 && Math.abs(this.spin) < 0.2 && Math.hypot(this.vx, this.vy) < 12) || this.age > 3) this.#stop();
  }

  #fly(dt) {
    this.vy += GRAVITY * dt;
    this.vx *= 1 - 0.12 * dt;
    this.spin = clamp(this.spin * (1 - 0.4 * dt), -26, 26);
    this.x += this.vx * dt; this.y += this.vy * dt; this.angle += this.spin * dt;

    const [sin, cos] = [Math.sin(this.angle), Math.cos(this.angle)];
    const [a, b] = [this.halfWidth, this.halfHeight];
    const middle = [this.x + this.belly * sin, this.y - this.belly * cos];
    const tall = Math.hypot(a * sin, b * cos);
    const wide = Math.hypot(a * cos, b * sin);
    const { left, right, top, floor } = this.area;

    const wall = Math.max(0, left - (middle[0] - wide)) - Math.max(0, middle[0] + wide - right);
    if (wall) {
      this.x += wall;
      if (Math.sign(this.vx) === -Math.sign(wall)) {
        this.#hit(Math.abs(this.vx), 0.25);
        this.vx *= -0.6;
        this.spin += clamp(this.vy / 90, -8, 8) * Math.sign(wall);
      }
    }
    if (middle[1] - tall < top && this.vy < 0) { this.y += top - (middle[1] - tall); this.#hit(-this.vy, 0.25); this.vy *= -0.4; }

    const deep = middle[1] + tall - floor;
    if (deep < 0) return this.age > LONGEST && this.start('settle');
    this.y -= deep;
    const drop = this.y - floor;                                        // from the floor up to his centre of mass, negative
    if (this.vy > 150) {
      this.#hit(this.vy, 1);
      this.#rub(-drop, 0.35);
      this.vy *= -BOUNCE;
      return;
    }
    this.vy = Math.min(this.vy, 0);
    // Standing: the floor pushes up under the lowest point of his round belly, and that rolls him upright.
    const lowest = this.belly * sin + ((a * a - b * b) * sin * cos) / tall;
    this.spin += (-(GRAVITY * lowest) / this.inertia - 6.5 * this.spin) * dt;
    this.#rub(-drop, 9 * dt);
    this.vx *= 1 - 4 * dt;
    if (Math.abs(this.vx) < 160) this.vx += (clamp(this.x, this.room.left, this.room.right) - this.x) * 90 * dt - (this.x === clamp(this.x, this.room.left, this.room.right) ? 0 : 9 * this.vx * dt);
    const lean = upright(this.angle);
    if (Math.abs(lean) < 0.03 && Math.abs(this.spin) < 0.25 && Math.abs(this.vx) < 9 && Math.abs(this.x - clamp(this.x, this.room.left, this.room.right)) < 0.6) {
      this.angle = lean;
      this.start('settle');
    } else if (this.age > LONGEST) this.start('settle');
  }

  /** Friction at the feet: sliding turns into rolling. */
  #rub(height, share) {
    const slip = this.vx - this.spin * height;
    const change = -slip * Math.min(1, share) * 0.4;
    this.vx += change;
    this.spin -= (change * height) / this.inertia;
  }

  #hit(speed, softness) {
    if (speed > 150) this.hits.push({ speed, x: this.x, y: this.y });
    this.squashSpeed += Math.min(9, speed * 0.0045) * softness;
  }

  /** Soft parts: his body squashes, his clothes swing and his pupils roll. */
  #wobble(dt) {
    this.squashSpeed += (-980 * this.squash - 11 * this.squashSpeed) * dt;
    this.squash = clamp(this.squash + this.squashSpeed * dt, -0.2, 0.34);
    const [px, py] = turn(this.push, -this.angle).map((v) => clamp(v / GRAVITY, -3, 3));
    this.looseSpeed += (-(100 * Math.hypot(px, py)) * Math.sin(this.loose - Math.atan2(-px, py)) - 6 * this.looseSpeed) * dt;
    this.loose = clamp(this.loose + this.looseSpeed * dt, -2.2, 2.2);
    const reach = Math.max(1, Math.hypot(px, py - 1) / 1.2);
    this.eyes = [this.eyes[0] + (px / reach - this.eyes[0]) * 14 * dt, this.eyes[1] + ((py - 1) / reach - this.eyes[1]) * 14 * dt];
  }

  #stop() {
    this.x = clamp(this.x, this.room.left, this.room.right);
    this.y = clamp(this.y, this.room.top, this.room.bottom);
    Object.assign(this, { mode: 'rest', angle: 0, spin: 0, vx: 0, vy: 0, squash: 0, squashSpeed: 0, loose: 0, looseSpeed: 0, eyes: [0, 0], push: [0, GRAVITY] });
  }

  /** Impacts since the last call. */
  takeHits() { return this.hits.splice(0); }

  /** What to draw. Squashing keeps his feet on the ground. */
  get pose() {
    return { x: this.x, y: this.y + this.feet * this.squash, angle: this.angle, wide: 1 + this.squash * 0.7, tall: 1 - this.squash, loose: this.loose, eyes: this.eyes };
  }
}
