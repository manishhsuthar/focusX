// Turns what the camera sees into one word: screen, book, away, gone, phone, sleepy.
// Pure logic, no browser APIs, so it can be tested on its own.

const DEG = 180 / Math.PI;
const EYES = { yaw: 30, pitch: 24 };   // degrees a full eye movement adds to the head angle
// The tracker reads a head that is clearly turned away as only about 27 degrees, so stay well inside that.
const RADIUS = { yaw: 19, pitch: 13, up: 9 };   // tight above: the camera sits over the screen, so work is never up there
const PAST_BOOK = 1.4;             // in zone sizes: heads sink lower during a long read
const BODY_SLACK = 1.3;           // the body model is less exact than the face model
export const LEVELS = { strict: 0.75, normal: 1, relaxed: 1.35 };
export const CALIBRATION_VERSION = 4;

// A face much smaller than yours, or far from where you sit, is a poster, a photo or someone behind you.
const SMALLEST_FACE = 0.55;
const FARTHEST_FACE = 1.6;        // in face heights
const PERSON_MEMORY = 9;          // seconds a person sighting stays valid
const FACE_LIMIT = 480;           // seconds without seeing the face before we ask

// Eyes that read a book look just as shut to a camera as eyes that sleep. Only the head tells them apart: it sinks
// for a book. So shut eyes count only while the head stays up at the laptop.
const SHUT = 0.5;                 // compared with your own open eyes in the set-up
const SHUT_SEC = 1.25;            // a blink is shorter than this
const SINK = { least: 3, most: 5, share: 0.3 };   // degrees the head may sink before it is a book

export const DEFAULT_CALIBRATION = {
  version: CALIBRATION_VERSION,
  screen: { yaw: 0, pitch: -5 },
  book: { yaw: 0, pitch: -35 },
  body: { screen: { yaw: 0, pitch: -10 }, book: { yaw: 0, pitch: -45 } },
  head: { screen: { yaw: 0, pitch: -5 }, book: { yaw: 0, pitch: -30 } },
  eyes: { screen: 0.3, book: 0 },
  reach: 1,
  mine: null,
};

/** Where you look, from MediaPipe's 4x4 column-major matrix plus eye blendshapes. headYaw and headPitch leave the eyes out. */
export function gazeFrom(matrix, shapes = {}) {
  const [x, y, z] = [matrix[8], matrix[9], matrix[10]];
  const len = Math.hypot(x, y, z) || 1;
  const s = (name) => shapes[name] || 0;
  const eyeX = (s('eyeLookOutLeft') + s('eyeLookInRight') - s('eyeLookInLeft') - s('eyeLookOutRight')) / 2;
  const eyeY = (s('eyeLookUpLeft') + s('eyeLookUpRight') - s('eyeLookDownLeft') - s('eyeLookDownRight')) / 2;
  const headYaw = Math.atan2(x, z) * DEG;
  const headPitch = Math.asin(Math.max(-1, Math.min(1, y / len))) * DEG;
  return { yaw: headYaw + eyeX * EYES.yaw, pitch: headPitch + eyeY * EYES.pitch, headYaw, headPitch };
}

/** How open the eyes are: height divided by width, about 0.3 when open and under 0.14 when shut. */
export function eyeOpening(points, aspect = 1) {
  const gap = (a, b) => Math.hypot((points[a].x - points[b].x) * aspect, points[a].y - points[b].y);
  return ((gap(159, 145) + gap(158, 153)) / gap(33, 133) + (gap(386, 374) + gap(385, 380)) / gap(362, 263)) / 4;
}

/** Head direction from the body model's 3D points: from between the ears to the nose. Works when the face is hidden. */
export function headFromBody(points) {
  const [nose, left, right] = [points[0], points[7], points[8]];
  const [x, y, z] = ['x', 'y', 'z'].map((k) => nose[k] - (left[k] + right[k]) / 2);
  return { yaw: Math.atan2(x, -z) * DEG, pitch: -Math.atan2(y, Math.hypot(x, z)) * DEG };
}

/** What the set-up remembers of a face. */
export const LOOK = ['yaw', 'pitch', 'headYaw', 'headPitch', 'open'];

/** The middle value of each key. Unlike a mean, it ignores a stray glance during set-up. */
export function middle(list, keys = ['yaw', 'pitch']) {
  return Object.fromEntries(keys.map((key) => [key, list.map((p) => p[key]).sort((a, b) => a - b)[list.length >> 1]]));
}

/**
 * Where a pose sits relative to the line from "laptop" to "book".
 * along: 0 at the laptop, 1 at the book. off: 1 is the edge of the allowed zone, whose size is scaled by k.
 */
export function locate(pose, { screen, book }, k = 1) {
  const unit = (p) => [(p.yaw - screen.yaw) / RADIUS.yaw, (p.pitch - screen.pitch) / (p.pitch > screen.pitch ? RADIUS.up : RADIUS.pitch)];
  const b = unit(book);
  const p = unit(pose);
  const len2 = b[0] ** 2 + b[1] ** 2;
  const along = len2 < 0.05 ? 0 : (p[0] * b[0] + p[1] * b[1]) / len2;
  // Books come closer than where you calibrated, so the zone runs on a little past it.
  const past = len2 < 0.05 ? 0 : 1 + PAST_BOOK / Math.sqrt(len2);
  const t = Math.max(0, Math.min(past, along));
  const off = Math.hypot(p[0] - b[0] * t, p[1] - b[1] * t) / k;
  return { along, off };
}

/** Index of the biggest face, or -1. faces: [{ size }] */
export const biggest = (faces) => faces.reduce((best, f, i) => (best < 0 || f.size > faces[best].size ? i : best), -1);

/**
 * Builds the saved set-up from what was seen in each step. seen.screen, seen.book and seen.away are
 * { face, body, place }; each can be null. place is { x, y, size } of the face, in picture heights.
 * Returns { calibration, oneZone } or { problem: 'screen' | 'book' | 'away' }.
 */
export function fit({ screen, book, away }) {
  if (!screen?.face) return { problem: 'screen' };
  const gaze = ({ yaw, pitch }) => ({ yaw, pitch });
  const head = (f) => ({ yaw: f.headYaw ?? f.yaw, pitch: f.headPitch ?? f.pitch });
  const open = (f) => f.open ?? 0.3;
  const c = {
    version: CALIBRATION_VERSION, screen: gaze(screen.face), book: gaze(screen.face), body: null, reach: 1, mine: screen.place ?? null,
    head: { screen: head(screen.face), book: head(screen.face) }, eyes: { screen: open(screen.face), book: open(screen.face) },
  };
  // The body model is only worth asking if it clearly saw the head go down.
  const sank = !!(book?.body && screen.body) && screen.body.pitch - book.body.pitch >= 12;
  if (sank) c.body = { screen: screen.body, book: book.body };
  if (book) {
    if (book.face) {
      c.book = gaze(book.face);
      c.head.book = head(book.face);
      c.eyes.book = open(book.face);
    } else if (sank) {                       // face hidden while reading: take the direction from the body
      c.book = {
        yaw: screen.face.yaw + book.body.yaw - screen.body.yaw,
        pitch: screen.face.pitch + Math.min(-15, book.body.pitch - screen.body.pitch),
      };
      c.head.book = c.book;
      c.eyes.book = 0;
    } else return { problem: 'book' };
  }
  if (away?.face) {
    // Put the edge well before the place you drift to, but never so tight that reading trips it.
    const { off } = locate(away.face, c);
    if (off < 0.8) return { problem: 'away' };
    c.reach = Math.max(0.7, Math.min(1, off * 0.65));
  }
  // A book right beside the screen cannot be told apart from it. That is fine, both are work.
  return { calibration: c, oneZone: Math.hypot((c.book.yaw - c.screen.yaw) / RADIUS.yaw, (c.book.pitch - c.screen.pitch) / RADIUS.pitch) < 0.8 };
}

/**
 * You were asked to read your book, but it looked like something else. Learns the book again from those looks.
 * Returns { seen, calibration, oneZone }, or null when it is too much like looking away.
 */
export function relearnBook(seen, looks) {
  const face = middle(looks, LOOK);
  const gap = (a, b) => Math.hypot((a.yaw - b.yaw) / RADIUS.yaw, (a.pitch - b.pitch) / RADIUS.pitch);
  if (face.pitch > seen.screen.face.pitch - 5) return null;             // a book is lower than the screen
  if (seen.away?.face && seen.book.face && gap(face, seen.away.face) < gap(face, seen.book.face)) return null;
  const next = { ...seen, book: { ...seen.book, face } };
  const result = fit(next);
  return result.problem ? null : { seen: next, ...result };
}

/**
 * You were asked to read your book, and your eyes did go down, but not far enough to count as the book.
 * Moves only the line between laptop and book, so it can never change what rings the alarm.
 */
export const splitFor = (alongs) => Math.max(0.12, [...alongs].sort((a, b) => a - b)[alongs.length >> 1] * 0.6);

export function createAttention({ calibration = DEFAULT_CALIBRATION, level = 'normal', watchPhone = true } = {}) {
  const size = (LEVELS[level] ?? 1) * (calibration.reach ?? 1);
  const { mine, head: heads, eyes } = calibration;
  const drop = heads.screen.pitch - heads.book.pitch;
  const sink = Math.max(SINK.least, Math.min(SINK.most, drop * SINK.share));
  // Someone who reads with only the eyes, head still, would set off the alarm at every page.
  const knowsShut = drop >= 6 || eyes.book >= eyes.screen * 0.75;
  const isMe = ({ x, y, size }) => !mine || (size >= mine.size * SMALLEST_FACE && Math.hypot(x - mine.x, y - mine.y) <= mine.size * FARTHEST_FACE);
  let pose = null;            // smoothed
  let faceAt = -Infinity;
  let personAt = -Infinity;
  let phoneHits = 0;
  let shutSince = null;
  let last = 'screen';        // the last answer given with open eyes
  let height = heads.screen.pitch;   // how high you hold your head at the laptop right now

  const isShut = (open, head) => knowsShut && open < eyes.screen * SHUT * (shutSince === null ? 1 : 1.25)
    && height - head.pitch <= sink && locate(head, heads).along <= SINK.share;

  /**
   * sample: { t (sec), face, yaw, pitch, headYaw, headPitch, open, x, y, size, body, objects }
   * body is { yaw, pitch } or null, objects is { person, phone } or null.
   */
  function read(sample) {
    const { t } = sample;
    if (sample.objects) {
      if (sample.objects.person) personAt = t;
      phoneHits = sample.objects.phone ? phoneHits + 1 : 0;
    }
    if (watchPhone && phoneHits >= 2) return 'phone';

    read.byEyes = false;        // true when only the eyes look away and the head does not
    if (sample.face && isMe(sample)) {
      const head = { yaw: sample.headYaw ?? sample.yaw, pitch: sample.headPitch ?? sample.pitch };
      const headOff = locate(head, heads, size).off > 1;
      if (isShut(sample.open ?? 1, head)) {
        // Shut eyes seem to look down, which would pass for a book. So only the head counts here.
        personAt = faceAt = t;
        shutSince ??= t;
        if (headOff) return 'away';
        return t - shutSince >= SHUT_SEC ? 'sleepy' : last;
      }
      shutSince = null;
      pose = !pose || t - faceAt > 1.5
        ? { yaw: sample.yaw, pitch: sample.pitch }
        : { yaw: pose.yaw * 0.4 + sample.yaw * 0.6, pitch: pose.pitch * 0.4 + sample.pitch * 0.6 };
      personAt = faceAt = t;
      const spot = locate(pose, calibration, size);
      read.byEyes = spot.off > 1 && !headOff;
      read.along = spot.along;
      last = spot.off > 1 ? 'away' : spot.along > (calibration.split ?? 0.5) ? 'book' : 'screen';
      // Learn your posture only from wide open eyes, never from eyes already on their way down to a book.
      if (last === 'screen' && (sample.open ?? 1) > eyes.screen * 0.75) height += (head.pitch - height) * 0.2;
      return last;
    }

    shutSince = null;
    if (sample.body) {
      // The face is hidden, either bent over a book or turned away. The body model knows which.
      personAt = t;
      if (!calibration.body || t - faceAt > FACE_LIMIT) return 'away';
      const spot = locate(sample.body, calibration.body, size * BODY_SLACK);
      // Only a head bent over the book hides the face honestly. A face towards the screen would be visible.
      return spot.off <= 1 && spot.along > 0.5 ? 'book' : 'away';
    }
    return t - personAt > PERSON_MEMORY ? 'gone' : 'away';
  }
  read.knowsShut = knowsShut;
  return read;
}
