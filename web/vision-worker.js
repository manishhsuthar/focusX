// Looks at camera frames a few times a second and reports what it sees.
// It runs in a worker so it keeps going at full speed while you are in another tab.
import { FaceLandmarker, ObjectDetector, PoseLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import ModuleFactory from './vendor/mediapipe/vision_wasm_module_internal.js';
import { gazeFrom, headFromBody } from './attention.js';

const TICK_MS = 250;
const OBJECTS_EVERY = 10;      // look for a person or a phone every 10th tick
const STALE_MS = 4000;         // no new frame for this long: the camera stopped
const files = {
  wasmLoaderPath: new URL('./vendor/mediapipe/vision_wasm_module_internal.js', import.meta.url).href,
  wasmBinaryPath: new URL('./vendor/mediapipe/vision_wasm_module_internal.wasm', import.meta.url).href,
};
const model = (name) => new URL(`./vendor/models/${name}`, import.meta.url).href;

let faces = null;
let objects = null;
let bodies = null;
let learning = false;          // set-up wants the body model on every look, not only when the face is lost
let frame = null;              // newest frame not yet looked at
let frameAt = 0;
let watching = false;
let run = 0;                   // changes on every start/stop so old readers quit
let count = 0;
let stamp = 0;

async function create(Task, options) {
  self.ModuleFactory = ModuleFactory;   // the library clears this after every use
  return Task.createFromOptions(files, options);
}

async function load() {
  faces ??= await create(FaceLandmarker, {
    baseOptions: { modelAssetPath: model('face_landmarker.task'), delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    minFaceDetectionConfidence: 0.4,
    minFacePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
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
    runningMode: 'IMAGE',       // in VIDEO mode it keeps guessing from the last picture after a fast turn
    numPoses: 1,
  });
}

function bodyIn(image) {
  const found = bodies.detect(image);
  const points = found.landmarks[0];
  if (!points || points[0].visibility < 0.5) return null;
  return headFromBody(found.worldLandmarks[0]);
}

function take(next) {
  frame?.close();
  frame = next;
  frameAt = performance.now();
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
  const out = { face: false, body: null, objects: null };
  const f = faces.detectForVideo(image, stamp);
  if (f.facialTransformationMatrixes.length) {
    const shapes = Object.fromEntries((f.faceBlendshapes[0]?.categories ?? []).map((c) => [c.categoryName, c.score]));
    Object.assign(out, gazeFrom(f.facialTransformationMatrixes[0].data, shapes), {
      face: true,
      eyesShut: Math.min(shapes.eyeBlinkLeft ?? 0, shapes.eyeBlinkRight ?? 0) > 0.55,
    });
  }
  if (!out.face || learning) out.body = bodyIn(image);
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
    const sample = look(image);
    postMessage({ type: 'tick', now, sample: { t: now / 1000, ...sample } });
  } catch (err) {
    postMessage({ type: 'error', message: String(err?.message ?? err) });
  } finally {
    image.close();
  }
}, TICK_MS);

onmessage = async ({ data }) => {
  if (data.type === 'start') {
    const id = ++run;
    try {
      await load();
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
  } else if (data.type === 'learn') {
    learning = data.on;
  } else if (data.type === 'stop') {
    run++;
    watching = false;
    frame?.close();
    frame = null;
  }
};
