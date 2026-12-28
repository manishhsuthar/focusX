// Draws Hoot while he is in the air. physics.js says where he is, this file only shows it.
import { h } from './dom.js';
import { draw, dress } from './hoot.js';
import { Flyer } from './physics.js';

const { desktop } = window;
const bird = h('div', { class: 'hoot', hidden: true }, draw());
document.body.append(bird);
const plain = matchMedia('(prefers-reduced-motion: reduce)');
let flyer = null;
let from = null;                 // the message that started it: { x, y, size, look, mood, dx, dy, origin }
let thrown = false;
let frame = 0;
let last = 0;

function show() {
  const { x, y, angle, wide, tall, loose, eyes } = flyer.pose;
  const unit = from.size / 238;
  const [cx, cy] = [114 * unit, 162 * unit];                 // his centre of mass in the drawing
  bird.style.transform = `translate(${(x - from.origin.x - cx).toFixed(2)}px, ${(y - from.origin.y - cy).toFixed(2)}px) scale(${wide.toFixed(4)}, ${tall.toFixed(4)}) rotate(${angle.toFixed(4)}rad)`;
  bird.style.setProperty('--loose', `${loose.toFixed(3)}rad`);
  bird.style.setProperty('--dx', `${(parseFloat(from.dx || 0) + eyes[0] * 11).toFixed(1)}px`);
  bird.style.setProperty('--dy', `${(parseFloat(from.dy || 0) + eyes[1] * 11).toFixed(1)}px`);
  if (flyer.dizzy) bird.dataset.mood = 'dizzy';
}

function puff({ speed, x, y }) {
  if (speed < 600) return;
  for (let i = 0; i < 8; i++) {
    const way = Math.PI * (1 + i / 7);
    const dot = h('i', { class: `puff${from.look?.snow === 'on' ? ' snow' : ''}`, onanimationend: () => dot.remove() });
    dot.style.cssText = `left:${x - from.origin.x - 6}px;top:${y - from.origin.y + flyer.feet - 10}px;--px:${Math.cos(way) * speed * 0.045}px;--py:${Math.sin(way) * speed * 0.018}px`;
    document.body.append(dot);
  }
}

function tick(now) {
  const moving = flyer.step(Math.min(0.1, (now - last) / 1000));
  last = now;
  show();
  flyer.takeHits().forEach(puff);
  if (moving) frame = requestAnimationFrame(tick); else landed();
}

const landed = () => desktop.flight({ phase: 'landed', x: flyer.x, y: flyer.y, kind: flyer.dizzy ? 'dizzy' : thrown ? 'landed' : 'placed' });

function run() {
  cancelAnimationFrame(frame);
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

const floorOf = (m) => ({ ...m.area, floor: m.room.bottom + flyer.feet });

const PHASES = {
  hold(m) {
    from = m;
    thrown = false;
    flyer = new Flyer(m);
    if (m.look) dress(bird, m.look);
    bird.style.width = `${m.size}px`;
    bird.style.transformOrigin = `${(114 / 238) * m.size}px ${(162 / 238) * m.size}px`;
    bird.dataset.mood = m.hand ? 'air' : 'quake';
    bird.hidden = false;
    show();
    if (m.hand) { flyer.grab(m.hand.x, m.hand.y); if (!plain.matches) run(); }
    requestAnimationFrame(() => requestAnimationFrame(() => desktop.flight({ phase: 'drawn' })));       // now the small window may hide him
  },
  move({ x, y }) {
    if (plain.matches) { flyer.x += x - flyer.hand[0]; flyer.y += y - flyer.hand[1]; }
    flyer.move(x, y);
    if (plain.matches) show();
  },
  drop(m) {
    thrown = flyer.drop({ area: floorOf(m), room: m.room, calm: m.calm || plain.matches }) === 'fly';
    run();
  },
  jolt(m) {
    flyer.jolt({ ...m, area: floorOf(m), home: { x: flyer.x, y: flyer.y } });
    run();
  },
  clear() {
    cancelAnimationFrame(frame);
    bird.hidden = true;
  },
};

desktop.onFly((m) => { if (m.phase === 'hold' || flyer) PHASES[m.phase]?.(m); });
