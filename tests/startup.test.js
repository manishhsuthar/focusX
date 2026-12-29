import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { entry, linuxStartup, quote } from '../desktop/startup.js';

const folder = () => mkdtempSync(path.join(os.tmpdir(), 'focusx-startup-'));

test('on writes one file, off takes it away again', () => {
  const home = folder();
  const list = linuxStartup(path.join(home, 'config', 'autostart'), '/opt/focusX/focusx');
  assert.equal(list.get(), false);
  list.set(false);                 // nothing to take away is fine
  list.set(true);
  list.set(true);
  assert.equal(list.get(), true);
  assert.deepEqual(readdirSync(path.join(home, 'config', 'autostart')), ['focusx.desktop']);
  assert.match(readFileSync(path.join(home, 'config', 'autostart', 'focusx.desktop'), 'utf8'), /^Exec=env "\/opt\/focusX\/focusx"$/m);
  list.set(false);
  assert.equal(list.get(), false);
  rmSync(home, { recursive: true });
});

test('switched off somewhere else counts as off, and stays off', () => {
  const home = folder();
  const list = linuxStartup(home, '/a/focusx');
  for (const line of ['Hidden=true', 'X-GNOME-Autostart-enabled=false']) {
    writeFileSync(path.join(home, 'focusx.desktop'), entry('/old/focusx').replace('X-GNOME-Autostart-enabled=true', line));
    assert.equal(list.get(), false, line);
    list.refresh();
    assert.match(readFileSync(path.join(home, 'focusx.desktop'), 'utf8'), /\/old\/focusx/);
  }
  rmSync(home, { recursive: true });
});

test('the entry follows when focusX moved, and is not made when it was off', () => {
  const home = folder();
  linuxStartup(home, '/downloads/focusX-1.0.AppImage').set(true);
  linuxStartup(home, '/apps/focusX-1.1.AppImage').refresh();
  assert.equal(readFileSync(path.join(home, 'focusx.desktop'), 'utf8'), entry('/apps/focusX-1.1.AppImage'));
  linuxStartup(home, '').set(false);
  linuxStartup(home, '/apps/focusX-1.1.AppImage').refresh();
  assert.deepEqual(readdirSync(home), []);
  rmSync(home, { recursive: true });
});

test('strange folder names are written the way desktops read them', () => {
  assert.equal(quote('/home/a b/focusx'), '"/home/a b/focusx"');
  assert.equal(quote('/x/100%/f'), '"/x/100%%/f"');
  assert.equal(quote('/x/$a`b"c\\d'), '"/x/\\\\$a\\\\`b\\\\"c\\\\\\\\d"');
});
