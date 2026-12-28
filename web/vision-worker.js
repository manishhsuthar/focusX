// Looks at camera frames a few times a second and reports what it sees.
// It runs in a worker so it keeps going at full speed while you are in another tab.
import { FaceLandmarker, GestureRecognizer, ObjectDetector, PoseLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import ModuleFactory from './vendor/mediapipe/vision_wasm_module_internal.js';
import { biggest, eyeOpening, gazeFrom, headFromBody } from './attention.js';
import { REMARKS, SURE, handSquares } from './held.js';
import { HEIGHT, ShakeMeter, WIDTH } from './shake.js';

const TICK_MS = 250;
const OBJECTS_EVERY = 10;      // look for a person or a phone every 10th tick
const STALE_MS = 4000;         // no new frame for this long: the camera stopped
const GIVE_UP = 12;            // this many errors in a row: it will not get better
const FROZEN_LOOKS = 20;       // a real camera always has a little noise, so this many identical pictures means it is stuck
const files = {
  wasmLoaderPath: new URL('./vendor/mediapipe/vision_wasm_module_internal.js', import.meta.url).href,
  wasmBinaryPath: new URL('./vendor/mediapipe/vision_wasm_module_internal.wasm', import.meta.url).href,
};
const model = (name) => new URL(`./vendor/models/${name}`, import.meta.url).href;

let faces = null;
let objects = null;
let bodies = null;
let hands = null;
let watchHands = false;
let frame = null;              // newest frame not yet looked at
let frameAt = 0;
let watching = false;
let run = 0;                   // changes on every start/stop so old readers quit
let count = 0;
let stamp = 0;
let errors = 0;

async function create(Task, options) {
  self.ModuleFactory = ModuleFactory;   // the library clears this after every use
  return Task.createFromOptions(files, options);
}

async function load() {
  faces ??= await create(FaceLandmarker, {
    baseOptions: { modelAssetPath: model('face_landmarker.task'), delegate: 'CPU' },
    runningMode: 'IMAGE',       // each picture on its own; VIDEO mode sticks to whatever it followed before
    numFaces: 4,                // yours, and anything behind you that looks like a face
    minFaceDetectionConfidence: 0.4,
    minFacePresenceConfidence: 0.4,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
  });
  objects ??= await create(ObjectDetector, {
    baseOptions: { modelAssetPath: model('efficientdet_lite0.tflite'), delegate: 'CPU' },
    runningMode: 'VIDEO',
    maxResults: 6,
    scoreThreshold: 0.3,
    categoryAllowlist: ['person', 'cell phone'],
  });
  bodies ??= await create(PoseLandmarker, {
    baseOptions: { modelAssetPath: model('pose_landmarker_lite.task'), delegate: 'CPU' },
    runningMode: 'IMAGE',
    numPoses: 1,
  });
}

const thumb = new OffscreenCanvas(64, 48).getContext('2d', { willReadFrequently: true });
let lastThumb = null;
let sameCount = 0;
let checkFrozen = true;

function isFrozen(image) {
  thumb.drawImage(image, 0, 0, 64, 48);
  const { data } = thumb.getImageData(0, 0, 64, 48);
  sameCount = lastThumb && data.every((v, i) => v === lastThumb[i]) ? sameCount + 1 : 0;
  lastThumb = data;
  return sameCount >= FROZEN_LOOKS;
}

const small = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', { willReadFrequently: true });
small.imageSmoothingQuality = 'medium';
const meter = new ShakeMeter();
let shake = null;              // the newest shake, sent with the next look

/** Every picture is checked, not only the four a second that are looked at closely: a shake is quick. */
function feel(image) {
  small.drawImage(image, 0, 0, WIDTH, HEIGHT);
  shake = meter.look(small.getImageData(0, 0, WIDTH, HEIGHT).data, performance.now() / 1000) ?? shake;
}

async function loadHands() {
  hands ??= await create(GestureRecognizer, {
    baseOptions: { modelAssetPath: model('gesture_recognizer.task'), delegate: 'CPU' },
    runningMode: 'IMAGE',
    numHands: 1,
  });
}

const THING = 384;             // the thing recogniser wants a picture this big
const QUICK = 800;
const cut = new OffscreenCanvas(THING, THING).getContext('2d', { willReadFrequently: true });
let every = 0;                 // look at your hands this often (ms), 0 is never
let helper = null;             // recognises things in its own worker, starts when it first sees a hand
let asking = false;
let askedAt = 0;
let turn = 0;
let answer = null;
let lastThing = null;
let again = false;             // something new: look at the same hand once more, right away

function dropHelper() {
  helper?.terminate();
  helper = answer = lastThing = null;
  again = false;
  asking = false;
}

function askWhatIsHeld(image, squares, aspect) {
  if (!every || asking || !squares.length || performance.now() - askedAt < (again ? Math.min(every, QUICK) : every)) return;
  if (!helper) {
    helper = new Worker(new URL('./held-worker.js', import.meta.url), { type: 'module' });
    const fail = (message) => { every = 0; dropHelper(); postMessage({ type: 'error', message: `things: ${message}` }); };
    helper.onerror = (e) => fail(e.message || 'did not start');
    helper.onmessage = ({ data }) => {
      if (data.type !== 'held') return fail(data.message);
      asking = false;
      answer = { ...data, ...helper.at };
      const thing = REMARKS[data.name] && data.sure >= SURE ? data.name : null;
      again = Boolean(thing) && thing !== lastThing;
      lastThing = thing;
    };
  }
  const { x, y, size } = squares[(again ? turn : ++turn) % squares.length];      // two hands take turns
  const height = image.displayHeight ?? image.height, scale = THING / (size * height);
  cut.fillStyle = '#808080';
  cut.fillRect(0, 0, THING, THING);
  cut.drawImage(image, -x * height * scale, -y * height * scale, aspect * height * scale, height * scale);
  const { buffer } = cut.getImageData(0, 0, THING, THING).data;
  helper.at = { x: (x + size / 2) / aspect, y: y + size / 2 };
  helper.postMessage({ pixels: buffer }, [buffer]);
  asking = true;
  askedAt = performance.now();
}

function take(next) {
  frame?.close();
  frame = next;
  frameAt = performance.now();
  feel(next);
}

async function readFrames(readable, id) {
  const reader = readable.getReader();
  try {
    while (id === run) {
      const { value, done } = await reader.read();
      if (done) break;
      if (id === run) take(value); else value.close();
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

function look(image) {
  stamp = Math.max(stamp + 1, Math.round(performance.now()));   // must always increase
  const aspect = image.displayWidth ? image.displayWidth / image.displayHeight : image.width / image.height;
  const f = faces.detect(image);
  const p = bodies.detect(image);
  const list = f.faceLandmarks.map((points) => {
    let [x0, x1, y0, y1] = [1, 0, 1, 0];
    for (const { x, y } of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { x: ((x0 + x1) / 2) * aspect, y: (y0 + y1) / 2, size: y1 - y0, box: [x0, y0, x1, y1] };
  });
  const me = biggest(list);
  const out = { face: me >= 0, body: null, objects: null, faces: list.length };
  if (p.landmarks[0]?.[0].visibility >= 0.5) out.body = headFromBody(p.worldLandmarks[0]);
  if (out.face) {
    const shapes = Object.fromEntries((f.faceBlendshapes[me]?.categories ?? []).map((c) => [c.categoryName, c.score]));
    Object.assign(out, list[me], gazeFrom(f.facialTransformationMatrixes[me].data, shapes), {
      open: eyeOpening(f.faceLandmarks[me], aspect),
      smile: ((shapes.mouthSmileLeft ?? 0) + (shapes.mouthSmileRight ?? 0)) / 2,
      jaw: shapes.jawOpen ?? 0,
      brow: shapes.browInnerUp ?? 0,
      wink: Math.abs((shapes.eyeBlinkLeft ?? 0) - (shapes.eyeBlinkRight ?? 0)),
    });
  }
  if (watchHands && count % 2 === 0) {
    const seen = hands.recognize(image);
    const sign = seen.gestures[0]?.[0];
    out.sign = sign?.score >= 0.6 ? sign.categoryName : null;
    askWhatIsHeld(image, handSquares(seen.landmarks, p.landmarks[0], aspect), aspect);
  }
  if (answer) {
    out.held = answer;
    answer = null;
  }
  if (count++ % OBJECTS_EVERY === 0) {
    const seen = objects.detectForVideo(image, stamp).detections.map((d) => d.categories[0]);
    out.objects = {
      person: seen.some((c) => c.categoryName === 'person'),
      phone: seen.some((c) => c.categoryName === 'cell phone' && c.score >= 0.5),
    };
  }
  return out;
}

setInterval(() => {
  const now = Date.now();
  if (!watching) return postMessage({ type: 'tick', now, sample: null });
  if (!frame) {
    postMessage({ type: 'want-frame' });
    if (performance.now() - frameAt > STALE_MS) postMessage({ type: 'tick', now, sample: { stopped: true } });
    return;
  }
  const image = frame;
  frame = null;
  try {
    if (checkFrozen && isFrozen(image)) {
      sameCount = 0;
      postMessage({ type: 'frozen' });
      return postMessage({ type: 'tick', now, sample: { stopped: true } });
    }
    const sample = look(image);
    postMessage({ type: 'tick', now, sample: { t: now / 1000, shake, ...sample } });
    shake = null;
    errors = 0;
  } catch (err) {
    const message = String(err?.message ?? err);
    if (++errors < GIVE_UP) postMessage({ type: 'error', message });
    else { watching = false; postMessage({ type: 'failed', message: `Face tracking does not work on this computer (${message.slice(0, 120)}). You can study without the camera.` }); }
  } finally {
    image.close();
  }
}, TICK_MS);

onmessage = async ({ data }) => {
  if (data.type === 'start') {
    const id = ++run;
    checkFrozen = data.checkFrozen;
    errors = 0;
    sameCount = 0;
    meter.reset();
    shake = null;
    try {
      await load();
      if (data.hands) await loadHands();
      watchHands = data.hands;
      if (id !== run) return;
      frameAt = performance.now();
      watching = true;
      postMessage({ type: 'ready' });
      if (data.readable) await readFrames(data.readable, id);
    } catch (err) {
      postMessage({ type: 'failed', message: String(err?.message ?? err) });
    }
  } else if (data.type === 'frame') {
    if (watching) take(data.bitmap); else data.bitmap.close();
  } else if (data.type === 'things') {
    every = data.every;
    if (!every) dropHelper();
  } else if (data.type === 'stop') {
    run++;
    watching = false;
    dropHelper();
    frame?.close();
    frame = null;
  }
};
