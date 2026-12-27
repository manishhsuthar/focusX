// Turns what the camera sees into one word: screen, book, away, gone, phone, sleepy.
// Pure logic, no browser APIs, so it can be tested on its own.

const DEG = 180 / Math.PI;
const EYE_WEIGHT = 24;            // degrees a full eye movement adds to the head angle
// The tracker reads a head that is clearly turned away as only about 27 degrees, so stay well inside that.
const RADIUS = { yaw: 19, pitch: 13 };
const BODY_SLACK = 1.3;           // the body model is less exact than the face model
export const LEVELS = { strict: 0.75, normal: 1, relaxed: 1.35 };
export const CALIBRATION_VERSION = 2;

const PERSON_MEMORY = 9;          // seconds a person sighting stays valid
const FACE_LIMIT = 480;           // seconds without seeing the face before we ask
const EYES_SHUT_SEC = 3;

export const DEFAULT_CALIBRATION = {
  version: CALIBRATION_VERSION,
  screen: { yaw: 0, pitch: -5 },
  book: { yaw: 0, pitch: -35 },
  body: { screen: { yaw: 0, pitch: -10 }, book: { yaw: 0, pitch: -45 } },
  reach: 1,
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

export function average(poses) {
  // The median ignores a stray glance during set-up.
  const mid = (key) => {
    const v = poses.map((p) => p[key]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  return { yaw: mid('yaw'), pitch: mid('pitch') };
}

/**
 * Where a pose sits relative to the line from "laptop" to "book".
 * along: 0 at the laptop, 1 at the book. off: 1 is the edge of the allowed zone, whose size is scaled by k.
 */
export function locate(pose, { screen, book }, k = 1) {
  const unit = (p) => [(p.yaw - screen.yaw) / RADIUS.yaw, (p.pitch - screen.pitch) / RADIUS.pitch];
  const b = unit(book);
  const p = unit(pose);
  const len2 = b[0] ** 2 + b[1] ** 2;
  const along = len2 < 0.05 ? 0 : (p[0] * b[0] + p[1] * b[1]) / len2;
  // Books come closer than where you calibrated, so the zone runs on a little past it.
  const past = len2 < 0.05 ? 0 : 1 + 0.6 / Math.sqrt(len2);
  const t = Math.max(0, Math.min(past, along));
  const off = Math.hypot(p[0] - b[0] * t, p[1] - b[1] * t) / k;
  return { along, off };
}

/**
 * Builds the saved set-up from what was seen in each step. seen.screen, seen.book and seen.away are
 * { face, body }, either of which can be null. Returns { calibration } or { problem: 'screen' | 'book' | 'away' }.
 */
export function fit({ screen, book, away }) {
  if (!screen?.face) return { problem: 'screen' };
  const c = { version: CALIBRATION_VERSION, screen: screen.face, book: screen.face, body: null, reach: 1 };
  if (book) {
    if (book.face) c.book = book.face;
    else if (book.body && screen.body) {   // face hidden while reading: take the direction from the body
      c.book = {
        yaw: screen.face.yaw + book.body.yaw - screen.body.yaw,
        pitch: screen.face.pitch + Math.min(-15, book.body.pitch - screen.body.pitch),
      };
    } else return { problem: 'book' };
  }
  if (screen.body) c.body = { screen: screen.body, book: book?.body ?? screen.body };
  if (away?.face) {
    // Put the edge well before the place you drift to, but never so tight that reading trips it.
    const { off } = locate(away.face, c);
    if (off < 0.8) return { problem: 'away' };
    c.reach = Math.max(0.7, Math.min(1, off * 0.65));
  }
  return { calibration: c };
}

export function createAttention({ calibration = DEFAULT_CALIBRATION, level = 'normal', watchPhone = true } = {}) {
  const size = (LEVELS[level] ?? 1) * (calibration.reach ?? 1);
  let pose = null;            // smoothed
  let faceAt = -Infinity;
  let personAt = -Infinity;
  let phoneHits = 0;
  let shutSince = null;

  /**
   * sample: { t (sec), face, yaw, pitch, eyesShut, body, objects }
   * body is { yaw, pitch } or null, objects is { person, phone } or null.
   */
  return function read(sample) {
    const { t } = sample;
    if (sample.objects) {
      if (sample.objects.person) personAt = t;
      phoneHits = sample.objects.phone ? phoneHits + 1 : 0;
    }
    if (watchPhone && phoneHits >= 2) return 'phone';

    if (sample.face) {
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
