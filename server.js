// focusX local server. Serves the app, saves your study log, relays YouTube status.
// Only listens on this computer (127.0.0.1). The desktop app runs it inside itself; "node server.js" is for the browser.
import { spawn } from 'node:child_process';
import { copyFile, mkdir, open, readFile, rename, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = import.meta.dirname;
const WEB = path.join(ROOT, 'web');
const MAX_BODY = 32 * 1024 * 1024;
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', wasm: 'application/wasm',
};

// connect-src 'self' is what keeps the camera private: the browser itself refuses to let any script here (including the
// face-tracking library, which tries to send usage stats to Google) talk to anything except this server.
const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:",
    "connect-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache',
};

const missing = (err) => { if (err.code === 'ENOENT') return null; throw err; };
const today = () => new Date().toLocaleDateString('sv');       // 2026-12-28

/** On Windows a virus scanner may hold a new file for a moment, so moving it into place can need a second try. */
async function replace(from, to) {
  for (let left = 20; ; left--) {
    try { return await rename(from, to); } catch (err) {
      if (!left || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
      await new Promise((done) => setTimeout(done, 50));
    }
  }
}

/** The study log: one JSON file, replaced in one go, with one backup per day. */
export class Store {
  constructor(folder) {
    this.folder = folder;
    this.path = path.join(folder, 'focusx.json');
    this.last = Promise.resolve();
  }

  async read() {
    const text = await readFile(this.path, 'utf8').catch(missing);
    return text === null ? { rev: 0 } : JSON.parse(text);
  }

  /** Saves doc if it is based on the newest version, one at a time. Gives { ok, rev }. */
  write(doc) {
    const job = this.last.then(() => this.#write(doc));
    this.last = job.catch(() => {});
    return job;
  }

  async #write(doc) {
    const current = (await this.read()).rev ?? 0;
    if (doc.rev !== current) return { ok: false, rev: current };
    const rev = current + 1;
    await mkdir(this.folder, { recursive: true });
    const backup = path.join(this.folder, `backup-${today()}.json`);
    if (!await stat(backup).catch(missing)) await copyFile(this.path, backup).catch(missing);
    const fresh = path.join(this.folder, 'focusx.tmp');
    const file = await open(fresh, 'w');
    try {
      await file.writeFile(JSON.stringify({ ...doc, rev }));
      await file.sync();
    } finally { await file.close(); }
    await replace(fresh, this.path);
    return { ok: true, rev };
  }
}

/** Something said a moment ago. Too old means it no longer counts. */
class Recent {
  constructor(seconds, none) { Object.assign(this, { seconds, none, value: none, at: -Infinity }); }
  set(value) { this.value = value; this.at = performance.now(); }
  get() { return performance.now() - this.at < this.seconds * 1000 ? this.value : this.none; }
}

async function bodyOf(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_BODY) throw new RangeError('too big');
    parts.push(part);
  }
  const doc = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) throw new TypeError('expected an object');
  return doc;
}

/** A file inside web/, or null. */
function fileFor(url) {
  try {
    const name = decodeURIComponent(url.split(/[?#]/)[0]);
    const file = path.join(WEB, name.endsWith('/') ? `${name}index.html` : name);
    return file.startsWith(WEB + path.sep) && !name.includes('\0') ? file : null;
  } catch { return null; }
}

export function makeServer(folder) {
  const store = new Store(folder);
  const live = new Recent(12, { running: false });             // from the app, for the YouTube extension
  const youtube = new Recent(6, { state: 'none' });            // and back

  async function answer(req, res) {
    const reply = (status, body) => {
      const bytes = Buffer.from(JSON.stringify(body));
      res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': bytes.length }).end(bytes);
    };
    const host = (req.headers.host ?? '').replace(/:\d+$/, '');
    if (!['127.0.0.1', 'localhost'].includes(host)) return reply(403, { error: 'forbidden' });       // another site pointing its own domain at this computer

    if (req.method === 'GET') {
      if (req.url === '/api/live') return reply(200, live.get());
      if (req.url === '/api/data') {
        try { return reply(200, await store.read()); } catch (err) {
          if (!(err instanceof SyntaxError)) throw err;
          return reply(500, { error: `${store.path} is damaged. Restore a backup from the same folder.` });
        }
      }
      const file = fileFor(req.url);
      const bytes = file && await readFile(file).catch(() => null);
      if (!bytes) return reply(404, { error: 'not found' });
      return res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream', 'Content-Length': bytes.length }).end(bytes);
    }

    if (req.method !== 'PUT') return reply(405, { error: 'not allowed' });
    // Other websites cannot add this header without a permission we never give.
    if (req.headers['x-focusx'] !== '1') return reply(403, { error: 'forbidden' });
    let doc;
    try { doc = await bodyOf(req); } catch { return reply(400, { error: 'bad request' }); }
    if (req.url === '/api/data') {
      const { ok, rev } = await store.write(doc);
      return reply(ok ? 200 : 409, { rev });
    }
    if (req.url === '/api/live') { live.set(doc); return reply(200, { youtube: youtube.get() }); }
    if (req.url === '/api/youtube') { youtube.set(doc); return reply(200, live.get()); }
    return reply(404, { error: 'not found' });
  }

  return http.createServer((req, res) => {
    answer(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'focusX could not do that.' }));
    });
  });
}

/** Starts listening. Gives the server, or null if the port is taken. */
export function serve(port, folder) {
  return new Promise((done, fail) => {
    const server = makeServer(folder);
    server.once('error', (err) => (['EADDRINUSE', 'EACCES'].includes(err.code) ? done(null) : fail(err)));
    server.listen(port, '127.0.0.1', () => done(server));
  });
}

function openBrowser(url) {
  const [command, ...args] = { win32: ['cmd', '/c', 'start', '', url], darwin: ['open', url] }[process.platform] ?? ['xdg-open', url];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { port: { type: 'string', default: '4747' }, data: { type: 'string', default: path.join(ROOT, 'data') }, 'no-open': { type: 'boolean' } } });
  const url = `http://127.0.0.1:${values.port}/`;
  const server = await serve(Number(values.port), values.data);
  console.log(server ? `focusX is running at ${url}\nYour study log: ${path.join(values.data, 'focusx.json')}\nPress Ctrl+C to stop.` : `Port ${values.port} is busy. focusX may already be running: ${url}`);
  if (!values['no-open']) openBrowser(url);
  if (!server) process.exitCode = 1;
}
