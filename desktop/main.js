// focusX as a desktop app. Two windows: a full one that stays hidden and does the work, and Hoot, who floats on top.
import { BrowserWindow, Menu, app, dialog, ipcMain, powerSaveBlocker, screen, session } from 'electron';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(import.meta.dirname);
const PORT = Number(process.env.FOCUSX_PORT) || 4747;
const DATA = process.env.FOCUSX_DATA || path.join(ROOT, 'data');
const SITE = `http://127.0.0.1:${PORT}`;
const ICON = path.join(import.meta.dirname, 'icon.png');
const EDGE = 12;                 // how far Hoot starts from the corner of the screen
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let full = null;
let owl = null;
let state = null;                // what the page last told us
let anchor = null;               // the corner of Hoot that stays in place: { x, y, side, vert }
let size = { w: 170, h: 170 };
let dragFrom = null;
let quitting = false;
let awake = null;

/* ---------- the study log server ---------- */

let server = null;

const alive = () => fetch(`${SITE}/api/live`).then((r) => r.json()).then((body) => 'running' in body).catch(() => false);

/** Uses a server that is already running, or starts one. Also brings it back if it ever stops. */
async function ensureServer() {
  if (await alive()) return true;
  if (!server) {
    server = spawn('python3', [path.join(ROOT, 'server.py'), '--no-open', '--port', PORT, '--data', DATA], { stdio: 'ignore' });
    server.on('error', () => { server = null; });
    server.on('exit', () => { server = null; });
  }
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    if (await alive()) return true;
  }
  return false;
}

/* ---------- where Hoot sits ---------- */

const memory = () => path.join(app.getPath('userData'), 'hoot.json');
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

function loadAnchor() {
  try {
    const saved = JSON.parse(readFileSync(memory(), 'utf8'));
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
  } catch { /* first start */ }
  const area = screen.getPrimaryDisplay().workArea;
  return { x: area.x + area.width - EDGE, y: area.y + area.height - EDGE, side: 'right', vert: 'bottom' };
}

/** Keeps the anchored corner still, whatever the size, and never leaves the screen. */
function place() {
  const { side, vert } = anchor;
  const area = screen.getDisplayNearestPoint({ x: anchor.x, y: anchor.y }).workArea;
  anchor.x = clamp(anchor.x, area.x, area.x + area.width);
  anchor.y = clamp(anchor.y, area.y, area.y + area.height);
  const x = clamp(side === 'right' ? anchor.x - size.w : anchor.x, area.x, Math.max(area.x, area.x + area.width - size.w));
  const y = clamp(vert === 'bottom' ? anchor.y - size.h : anchor.y, area.y, Math.max(area.y, area.y + area.height - size.h));
  owl.setBounds({ x, y, width: size.w, height: size.h });
  owl.webContents.send('place', { side, vert, room: vert === 'bottom' ? anchor.y - area.y : area.y + area.height - anchor.y });
}

/** After a drag: grow towards the middle of the screen from now on, so the panel always has room. */
function settle() {
  const b = owl.getBounds();
  const area = screen.getDisplayMatching(b).workArea;
  const side = b.x + b.width / 2 > area.x + area.width / 2 ? 'right' : 'left';
  const vert = b.y + b.height / 2 > area.y + area.height / 2 ? 'bottom' : 'top';
  anchor = { x: side === 'right' ? b.x + b.width : b.x, y: vert === 'bottom' ? b.y + b.height : b.y, side, vert };
  place();
  writeFileSync(memory(), JSON.stringify(anchor));
}

/* ---------- windows ---------- */

const web = {
  preload: path.join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false,
  backgroundThrottling: false,                    // the clock must run while the window is hidden
  autoplayPolicy: 'no-user-gesture-required',     // the alarm must ring even if you only clicked Hoot
};

function makeFull() {
  full = new BrowserWindow({ width: 1100, height: 820, minWidth: 420, minHeight: 500, show: false, title: 'focusX', icon: ICON, webPreferences: web });
  full.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    hideFull();
  });
  full.loadURL(`${SITE}/`);
}

function makeOwl() {
  owl = new BrowserWindow({
    width: size.w, height: size.h, show: false, title: 'Hoot', icon: ICON, webPreferences: web,
    frame: false, transparent: true, hasShadow: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true, type: 'toolbar',       // a toolbar stays out of Alt+Tab and the dock
  });
  owl.on('show', () => {          // the desktop forgets these whenever a window is hidden
    owl.setAlwaysOnTop(true);
    owl.setVisibleOnAllWorkspaces(true);
    owl.setSkipTaskbar(true);
  });
  owl.on('close', (e) => { if (!quitting) e.preventDefault(); });
  owl.loadURL(`${SITE}/widget.html`);
}

function showFull(page) {
  if (page) full.webContents.send('command', { name: 'page', value: page });
  full.show();
  full.focus();
}

function hideFull() {
  full.webContents.send('command', { name: 'hidden' });
  full.hide();
}

/** However the app is told to stop, the page first gets a moment to save a running block. */
let leaving = false;
async function leave() {
  if (leaving) return;
  leaving = true;
  full.webContents.send('command', { name: 'leave' });
  await Promise.race([new Promise((done) => ipcMain.once('left', done)), sleep(2500)]);
  quitting = true;
  app.quit();
}

/* ---------- messages ---------- */

const on = (channel, from, fn) => ipcMain.on(channel, (event, value) => { if (event.sender === from()?.webContents) fn(value); });

on('publish', () => full, (next) => {
  const before = state;
  state = next;
  owl.webContents.send('state', state);
  if (before?.hoot.hidden !== state.hoot.hidden) {
    if (state.hoot.hidden) { owl.hide(); showFull(); } else owl.showInactive();
  }
  if (state.alarm && !before?.alarm) owl.moveTop();
  const study = state.stage === 'focus';
  if (study && awake === null) awake = powerSaveBlocker.start('prevent-display-sleep');
  if (!study && awake !== null) { powerSaveBlocker.stop(awake); awake = null; }
});
on('window', () => full, (what) => (what === 'show' ? showFull() : hideFull()));
on('ready', () => owl, () => {
  place();
  if (state) owl.webContents.send('state', state);
});
on('size', () => owl, ({ w, h }) => {
  size = { w: clamp(Math.ceil(w), 60, 900), h: clamp(Math.ceil(h), 60, 1600) };
  if (!dragFrom) place();
});
on('drag', () => owl, ({ phase, dx, dy }) => {
  if (phase === 'start') dragFrom = owl.getBounds();
  else if (dragFrom && phase === 'move') owl.setBounds({ ...dragFrom, x: dragFrom.x + Math.round(dx), y: dragFrom.y + Math.round(dy) });
  else if (dragFrom) { dragFrom = null; settle(); }
});
on('command', () => owl, ({ name, value }) => {
  if (name === 'open') showFull(value);
  else if (name === 'quit') app.quit();
  else full.webContents.send('command', { name, value });
});

/* ---------- start ---------- */

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (full) { showFull(); if (!state?.hoot.hidden) owl.showInactive(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (e) => {
    if (quitting || !full) { quitting = true; return; }
    e.preventDefault();
    leave();
  });
  app.on('will-quit', () => server?.kill());
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => app.quit());    // logging out, or Ctrl+C

  // These windows only ever show our own pages.
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (e) => { if (!e.url.startsWith(`${SITE}/`)) e.preventDefault(); });
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    const allowed = new Set(['media', 'notifications', 'screen-wake-lock']);
    const ours = (url) => !!url && new URL(url).origin === SITE;
    session.defaultSession.setPermissionRequestHandler((_wc, name, done, { requestingUrl, mediaTypes }) =>
      done(ours(requestingUrl) && allowed.has(name) && !mediaTypes?.includes('audio')));
    session.defaultSession.setPermissionCheckHandler((_wc, name, origin) => ours(origin) && allowed.has(name));

    if (!await ensureServer()) {
      dialog.showErrorBox('focusX could not start', `Python 3 is needed, and port ${PORT} must be free.`);
      quitting = true;
      return app.quit();
    }
    setInterval(ensureServer, 5000);
    anchor = loadAnchor();
    makeOwl();
    makeFull();
    screen.on('display-metrics-changed', place);
    screen.on('display-removed', place);
  });
}
