// Turns what the camera sees into one word: screen, book, away, gone, phone, sleepy.
// Pure logic, no browser APIs, so it can be tested on its own.

const DEG = 180 / Math.PI;
const EYE_WEIGHT = 24;            // degrees a full eye movement adds to the head angle
// The tracker reads a head that is clearly turned away as only about 27 degrees, so stay well inside that.
const RADIUS = { yaw: 19, pitch: 13, up: 9 };   // tight above: the camera sits over the screen, so work is never up there
const PAST_BOOK = 1.4;             // in zone sizes: heads sink lower during a long read
const BODY_SLACK = 1.3;           // the body model is less exact than the face model
export const LEVELS = { strict: 0.75, normal: 1, relaxed: 1.35 };
export const CALIBRATION_VERSION = 3;

// A face much smaller than yours, or far from where you sit, is a poster, a photo or someone behind you.
const SMALLEST_FACE = 0.55;
const FARTHEST_FACE = 1.6;        // in face heights
const PERSON_MEMORY = 9;          // seconds a person sighting stays valid
const FACE_LIMIT = 480;           // seconds without seeing the face before we ask
const EYES_SHUT_SEC = 3;

export const DEFAULT_CALIBRATION = {
  version: CALIBRATION_VERSION,
  screen: { yaw: 0, pitch: -5 },
  book: { yaw: 0, pitch: -35 },
  body: { screen: { yaw: 0, pitch: -10 }, book: { yaw: 0, pitch: -45 } },
  reach: 1,
  mine: null,
};

/** Direction of the face from MediaPipe's 4x4 column-major matrix plus eye blendshapes. */
export function gazeFrom(matrix, shapes = {}) {
  const [x, y, z] = [matrix[8], matrix[9], matrix[10]];
  const len = Math.hypot(x, y, z) || 1;
  const s = (name) => shapes[name] || 0;
  const eyeX = (s('eyeLookOutLeft') + s('eyeLookInRight') - s('eyeLookInLeft') - s('eyeLookOutRight')) / 2;
  const eyeY = (s('eyeLookUpLeft') + s('eyeLookUpRight') - s('eyeLookDownLeft') - s('eyeLookDownRight')) / 2;
  return {
    yaw: Math.atan2(x, z) * DEG + eyeX * EYE_WEIGHT,
    pitch: Math.asin(Math.max(-1, Math.min(1, y / len))) * DEG + eyeY * EYE_WEIGHT,
  };
}

/** Head direction from the body model's 3D points: from between the ears to the nose. Works when the face is hidden. */
export function headFromBody(points) {
  const [nose, left, right] = [points[0], points[7], points[8]];
  const [x, y, z] = ['x', 'y', 'z'].map((k) => nose[k] - (left[k] + right[k]) / 2);
  return { yaw: Math.atan2(x, -z) * DEG, pitch: -Math.atan2(y, Math.hypot(x, z)) * DEG };
}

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
  const c = { version: CALIBRATION_VERSION, screen: screen.face, book: screen.face, body: null, reach: 1, mine: screen.place ?? null };
  // The body model is only worth asking if it clearly saw the head go down.
  const sank = !!(book?.body && screen.body) && screen.body.pitch - book.body.pitch >= 12;
  if (sank) c.body = { screen: screen.body, book: book.body };
  if (book) {
    if (book.face) c.book = book.face;
    else if (sank) {                       // face hidden while reading: take the direction from the body
      c.book = {
        yaw: screen.face.yaw + book.body.yaw - screen.body.yaw,
        pitch: screen.face.pitch + Math.min(-15, book.body.pitch - screen.body.pitch),
      };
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

export function createAttention({ calibration = DEFAULT_CALIBRATION, level = 'normal', watchPhone = true } = {}) {
  const size = (LEVELS[level] ?? 1) * (calibration.reach ?? 1);
  const { mine } = calibration;
  const isMe = ({ x, y, size }) => !mine || (size >= mine.size * SMALLEST_FACE && Math.hypot(x - mine.x, y - mine.y) <= mine.size * FARTHEST_FACE);
  let pose = null;            // smoothed
  let faceAt = -Infinity;
  let personAt = -Infinity;
  let phoneHits = 0;
  let shutSince = null;

  /**
   * sample: { t (sec), face, yaw, pitch, x, y, size, eyesShut, body, objects }
   * body is { yaw, pitch } or null, objects is { person, phone } or null.
   */
  return function read(sample) {
    const { t } = sample;
    if (sample.objects) {
      if (sample.objects.person) personAt = t;
      phoneHits = sample.objects.phone ? phoneHits + 1 : 0;
    }
    if (watchPhone && phoneHits >= 2) return 'phone';

    if (sample.face && isMe(sample)) {
      pose = !pose || t - faceAt > 1.5
        ? { yaw: sample.yaw, pitch: sample.pitch }
        : { yaw: pose.yaw * 0.4 + sample.yaw * 0.6, pitch: pose.pitch * 0.4 + sample.pitch * 0.6 };
      personAt = faceAt = t;
      const spot = locate(pose, calibration, size);
      if (spot.off > 1) { shutSince = null; return 'away'; }
      const state = spot.along > 0.5 ? 'book' : 'screen';
      // Eyes look shut to the camera when reading a book, so only trust this at the laptop.
      if (state === 'screen' && sample.eyesShut) {
        shutSince ??= t;
        if (t - shutSince >= EYES_SHUT_SEC) return 'sleepy';
      } else shutSince = null;
      return state;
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
  };
}
