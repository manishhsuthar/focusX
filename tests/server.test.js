import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { makeServer, serve } from '../server.js';

async function setUp(t) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'focusx-'));
  const server = makeServer(folder);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  t.after(async () => { server.closeAllConnections(); server.close(); await rm(folder, { recursive: true, force: true }); });
  // http.request sends paths and hosts exactly as written, fetch would tidy them up.
  const call = (method, url, body, headers = { 'X-FocusX': '1' }) => new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers }, async (res) => {
      const parts = [];
      for await (const part of res) parts.push(part);
      const text = Buffer.concat(parts).toString();
      done({ status: res.statusCode, headers: res.headers, text, json: () => JSON.parse(text) });
    });
    req.on('error', fail);
    req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
  });
  return { call, folder, port };
}

test('saves, and refuses writes based on an old version', async (t) => {
  const { call } = await setUp(t);
  assert.deepEqual((await call('GET', '/api/data')).json(), { rev: 0 });
  const saved = await call('PUT', '/api/data', { rev: 0, subjects: [{ name: 'Физика' }] });
  assert.deepEqual([saved.status, saved.json().rev], [200, 1]);
  assert.equal((await call('PUT', '/api/data', { rev: 0, subjects: [] })).status, 409);
  assert.equal((await call('GET', '/api/data')).json().subjects[0].name, 'Физика');
});

test('of many writes at the same moment exactly one wins', async (t) => {
  const { call } = await setUp(t);
  const all = await Promise.all(Array.from({ length: 12 }, (_, n) => call('PUT', '/api/data', { rev: 0, n })));
  assert.deepEqual(all.map((r) => r.status).sort(), [200, ...Array(11).fill(409)]);
  assert.equal((await call('GET', '/api/data')).json().rev, 1);
});

test('keeps one backup a day, from before the first change', async (t) => {
  const { call, folder } = await setUp(t);
  for (let rev = 0; rev < 3; rev++) await call('PUT', '/api/data', { rev, n: rev });
  const backups = (await readdir(folder)).filter((f) => f.startsWith('backup-'));
  assert.equal(backups.length, 1);
  assert.match(backups[0], /^backup-\d{4}-\d\d-\d\d\.json$/);
  assert.equal(JSON.parse(await readFile(path.join(folder, backups[0]), 'utf8')).n, 0);
});

test('a damaged log is reported and never overwritten', async (t) => {
  const { call, folder } = await setUp(t);
  const file = path.join(folder, 'focusx.json');
  await writeFile(file, '{"rev": 3, "blo');
  const read = await call('GET', '/api/data');
  assert.equal(read.status, 500);
  assert.match(read.json().error, /damaged/);
  t.mock.method(console, 'error', () => {});
  assert.equal((await call('PUT', '/api/data', { rev: 0 })).status, 500);
  assert.equal(await readFile(file, 'utf8'), '{"rev": 3, "blo');
});

test('blocks other sites', async (t) => {
  const { call } = await setUp(t);
  assert.equal((await call('PUT', '/api/data', { rev: 0 }, {})).status, 403);
  assert.equal((await call('GET', '/api/data', undefined, { Host: 'evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/data', { rev: 0 })).status, 405);
});

test('the page cannot reach the internet', async (t) => {
  const { call } = await setUp(t);
  const res = await call('GET', '/vision-worker.js');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-security-policy'], /connect-src 'self'/);
  assert.match(res.headers['content-type'], /^text\/javascript/);
  assert.match((await call('GET', '/')).headers['content-type'], /^text\/html/);
});

test('serves only the web folder', async (t) => {
  const { call } = await setUp(t);
  for (const url of ['/../server.js', '/%2e%2e/server.js', '/..%5cserver.js', '/%2e%2e%2fpackage.json', '/vendor/', '/vendor', '/%', '/a%00b', '/C:%5cWindows%5cwin.ini']) {
    assert.equal((await call('GET', url)).status, 404, url);
  }
});

test('relays between the app and the YouTube extension', async (t) => {
  const { call } = await setUp(t);
  assert.deepEqual((await call('GET', '/api/live')).json(), { running: false });
  await call('PUT', '/api/youtube', { state: 'asking' });
  assert.equal((await call('PUT', '/api/live', { running: true, subject: 'Physics' })).json().youtube.state, 'asking');
  assert.equal((await call('GET', '/api/live')).json().subject, 'Physics');
});

test('rejects junk', async (t) => {
  const { call } = await setUp(t);
  for (const junk of [[1], 'null', '{', '']) assert.equal((await call('PUT', '/api/data', junk)).status, 400);
  assert.equal((await call('PUT', '/api/nope', { a: 1 })).status, 404);
});

test('a taken port is no surprise', async (t) => {
  const { port, folder } = await setUp(t);
  assert.equal(await serve(port, folder), null);
});
