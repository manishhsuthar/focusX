import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const names = (text, pattern) => new Set([...text.matchAll(pattern)].map((m) => m[1]));

test('every button on the floating Hoot has something behind it', () => {
  const sent = names(file('web/widget.js'), /send\('(\w+)'/g);
  const table = file('web/app.js').match(/const COMMANDS = \{([\s\S]*?)\n\};/)[1];
  const known = names(table, /^  (\w+): \[/gm);
  const desktop = names(file('desktop/main.js'), /name === '(\w+)'/g);
  assert.ok(sent.size >= 10);
  assert.deepEqual([...sent].filter((name) => !known.has(name) && !desktop.has(name)), []);
});

test('both ends of the bridge use the same channels', () => {
  const bridge = file('desktop/preload.cjs');
  const main = file('desktop/main.js');
  for (const channel of names(bridge, /send\('(\w+)'\)/g)) {
    assert.ok(main.includes(`on('${channel}'`) || main.includes(`once('${channel}'`), channel);
  }
  for (const channel of names(bridge, /invoke\('(\w+)'/g)) assert.ok(main.includes(`handle('${channel}'`), channel);
  for (const channel of names(bridge, /listen\('(\w+)'\)/g)) assert.ok(main.includes(`send('${channel}'`), channel);
});

test('app.isPackaged does not decide where the log is', () => {
  // With the electron package of Arch Linux it is true for an app that runs from its folder, and then your log seems to be gone.
  assert.deepEqual(file('desktop/main.js').split('\n').filter((line) => line.includes('app.isPackaged')).map((line) => line.split(' ')[1]), ['INSTALLED', 'STRAY']);
  assert.match(file('desktop/main.js'), /^const INSTALLED = !process\.defaultApp;/m);
  assert.doesNotMatch(file('desktop/startup.js'), /app\.isPackaged/);
});
