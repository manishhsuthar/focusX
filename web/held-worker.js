// Names the thing in a small picture of your hand. It works alone, so it never slows down the face tracker.
// The model turns a picture into 512 numbers. things.json has the numbers for "a hand holding a calculator" and so on.
// The nearest ones win. tools/make-things.py made both files.
import * as ort from './vendor/onnxruntime/ort.wasm.bundle.min.mjs';

ort.env.wasm.wasmPaths = { wasm: new URL('./vendor/onnxruntime/ort-wasm-simd-threaded.wasm', import.meta.url).href };
ort.env.wasm.numThreads = 1;

const numbers = (text) => new Float32Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
const get = async (file) => {
  const res = await fetch(new URL(file, import.meta.url));
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res;
};

async function load() {
  const [words, model] = await Promise.all([get('./things.json').then((r) => r.json()), get('./vendor/models/pe_core_s16_384_int8.onnx').then((r) => r.arrayBuffer())]);
  const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return { session, size: words.size, scale: words.scale, things: Object.entries(words.things).map(([name, text]) => [name, numbers(text)]) };
}

let ready = null;

async function name(pixels) {
  ready ??= load();
  const { session, size, scale, things } = await ready;
  const area = size * size;
  const input = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) for (let c = 0; c < 3; c++) input[c * area + i] = pixels[i * 4 + c] / 127.5 - 1;
  const { meaning } = await session.run({ picture: new ort.Tensor('float32', input, [1, 3, size, size]) });
  const scores = things.map(([, words]) => scale * words.reduce((sum, w, i) => sum + w * meaning.data[i], 0));
  const top = Math.max(...scores);
  return { name: things[scores.indexOf(top)][0], sure: 1 / scores.reduce((sum, s) => sum + Math.exp(s - top), 0) };
}

onmessage = async ({ data }) => {
  try {
    const start = performance.now();
    const answer = await name(new Uint8ClampedArray(data.pixels));
    postMessage({ type: 'held', ...answer, ms: performance.now() - start });
  } catch (err) {
    postMessage({ type: 'failed', message: String(err?.message ?? err) });
  }
};
