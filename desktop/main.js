// focusX as a desktop app. A full window stays hidden and does the work, Hoot floats on top in a small one, and while you
// throw him around he is drawn in a third: the sky, as big as the screen, see-through, and clicks go straight through it.
import { BrowserWindow, Menu, app, dialog, ipcMain, powerMonitor, powerSaveBlocker, screen, session } from 'electron';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { serve } from '../server.js';
import { ears } from './ears.js';
import { bringHome } from './join.js';
import { startup } from './startup.js';

const ROOT = path.dirname(import.meta.dirname);
const PORT = Number(process.env.FOCUSX_PORT) || 4747;
const INSTALLED = !process.defaultApp;      // not app.isPackaged: that is always true with the electron package of Arch Linux
const STRAY = !INSTALLED && app.isPackaged && !process.env.FOCUSX_DATA;      // here 1.0.0 mixed them up and began a second log
const DATA = process.env.FOCUSX_DATA || path.join(INSTALLED ? app.getPath('userData') : ROOT, 'data');      // an installed app may not write in its own folder
const SITE = `http://127.0.0.1:${PORT}`;
const LOGIN = startup(app, ROOT, INSTALLED);     // the computer's list of programs that start by themselves
const EARS = ears({
  send: (bytes) => { if (!quitting && full) full.webContents.send('sound', bytes); },
  inPage: () => full.webContents.executeJavaScript('window.focusXListen?.().catch((err) => console.warn(err.message)); 0', true),      // true: Windows wants a click for this
});
const ICON = path.join(import.meta.dirname, 'icon.png');
const EDGE = 12;                 // how far Hoot starts from the corner of the screen
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let full = null;
let owl = null;
let sky = null;
let state = null;                // what the page last told us
let anchor = null;               // the corner of Hoot that stays in place: { x, y, side, vert }
let size = { w: 170, h: 170 };
let flight = null;               // while Hoot is in the air: how much room he needs around his centre of mass
let quitting = false;
let awake = null;

/* ---------- the study log server ---------- */

const alive = () => fetch(`${SITE}/api/live`).then((r) => r.json()).then((body) => 'running' in body).catch(() => false);

/** Uses a server that is already running, or becomes one. Also takes over if the other one ever stops. */
const ensureServer = async () => await alive() || !!await serve(PORT, DATA).catch(() => null) || alive();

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

/** He landed with his centre of mass at x, y. From here the window grows towards the middle, so the panel always has room. */
function settle({ x, y }) {
  const area = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea;
  const side = x > area.x + area.width / 2 ? 'right' : 'left';
  const vert = y > area.y + area.height / 2 ? 'bottom' : 'top';
  anchor = {
    x: Math.round(side === 'right' ? x + flight.right : x - flight.left), y: Math.round(vert === 'bottom' ? y + flight.bottom : y - flight.top), side, vert,
  };
  place();
  writeFileSync(memory(), JSON.stringify(anchor));
}

/** Where he may fly on the screen nearest to this point, and where his centre of mass may come to rest. */
function limits(point) {
  const { x, y, width, height } = screen.getDisplayNearestPoint({ x: Math.round(point.x), y: Math.round(point.y) }).workArea;
  return {
    area: { left: x, right: x + width, top: y },
    room: { left: x + flight.left, right: x + width - flight.right, top: y + flight.top, bottom: y + height - flight.bottom },
  };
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
    width: size.w, height: size.h, show: false, title: 'focusX friend', icon: ICON, webPreferences: web,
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

function makeSky() {
  sky = new BrowserWindow({
    width: 400, height: 300, show: false, title: 'focusX in the air', webPreferences: web,
    frame: false, transparent: true, hasShadow: false, resizable: false, focusable: false, alwaysOnTop: true, skipTaskbar: true, type: 'toolbar',
  });
  sky.setIgnoreMouseEvents(true);
  sky.on('close', (e) => { if (!quitting) e.preventDefault(); });
  sky.loadURL(`${SITE}/sky.html`);
}

/** The sky covers all your screens, so he can be carried from one to the other. */
function openSky() {
  const areas = screen.getAllDisplays().map((d) => d.workArea);
  const x = Math.min(...areas.map((a) => a.x));
  const y = Math.min(...areas.map((a) => a.y));
  sky.setBounds({ x, y, width: Math.max(...areas.map((a) => a.x + a.width)) - x, height: Math.max(...areas.map((a) => a.y + a.height)) - y });
  sky.showInactive();
}

const closeSky = () => setTimeout(() => { if (!flight && !quitting) sky.hide(); }, 200);

function showFull(page) {
  if (page) full.webContents.send('command', { name: 'page', value: page });
  full.show();
  full.focus();
}

function hideFull() {
  full.webContents.send('command', { name: 'hidden' });
  full.hide();
}

/** You opened the laptop again. The screens may have changed while it slept, and other windows may be in front. */
function wakeUp() {
  if (quitting || !state) return;
  place();
  if (!state.hoot.hidden) {
    owl.setAlwaysOnTop(true);
    owl.moveTop();
  }
  full.webContents.send('command', { name: 'awake' });
}

/** However the app is told to stop, the page first gets a moment to save a running block. */
let leaving = false;
async function leave() {
  if (leaving) return;
  leaving = true;
  EARS.stop();
  full.webContents.send('command', { name: 'leave' });
  await Promise.race([new Promise((done) => ipcMain.once('left', done)), sleep(2500)]);
  quitting = true;
  app.quit();
  setTimeout(() => app.exit(), 3000);      // everything is saved, so nothing may keep the app open now
}

/* ---------- messages ---------- */

// While quitting, the windows close one after another. A late message must not reach one that is already gone.
const on = (channel, from, fn) => ipcMain.on(channel, (event, value) => { if (!quitting && event.sender === from()?.webContents) fn(value); });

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
ipcMain.handle('startup', (event, on) => {
  if (event.sender !== full?.webContents) return null;
  try {
    if (typeof on === 'boolean') LOGIN.set(on);
    return LOGIN.get();
  } catch { return null; }          // a computer that does not let us: the page then hides the switch
});
ipcMain.handle('hear', (event, on) => (event.sender === full?.webContents ? EARS.hear(on === true) : false));
on('window', () => full, (what) => (what === 'show' ? showFull() : hideFull()));
on('ready', () => owl, () => {
  place();
  if (state) owl.webContents.send('state', state);
});
on('size', () => owl, ({ w, h }) => {
  size = { w: clamp(Math.ceil(w), 60, 900), h: clamp(Math.ceil(h), 60, 1600) };
  place();
});
on('air', () => owl, (m) => {
  if (m.phase === 'ready') openSky();
  else if (m.phase === 'hold') {
    const { left, right, top, bottom } = m;
    const window = owl.getBounds();
    flight = { left, right, top, bottom };
    openSky();
    const { x, y } = sky.getBounds();
    sky.webContents.send('fly', { ...m, x: window.x + m.x, y: window.y + m.y, origin: { x, y } });
  } else if (m.phase === 'shown') {
    flight = null;
    sky.webContents.send('fly', { phase: 'clear' });
    closeSky();
  } else if (m.phase === 'idle') closeSky();
  else if (flight) sky.webContents.send('fly', m.phase === 'move' ? m : { ...m, ...limits(m) });
});
on('flight', () => sky, (m) => {
  if (m.phase === 'landed' && flight) settle(m);
  owl.webContents.send('air', m);
});
on('command', () => owl, ({ name, value }) => {
  if (name === 'open') showFull(value);
  else if (name === 'quit') app.quit();
  else full.webContents.send('command', { name, value });
});

/* ---------- start ---------- */

/** Linux lets a window stay on top of others only through X11, and that can only be chosen on the command line. */
function restartOnX11() {
  if (process.platform !== 'linux' || !process.env.DISPLAY || process.argv.some((arg) => arg.startsWith('--ozone-platform='))) return false;
  spawn(process.env.APPIMAGE || process.execPath, [...process.argv.slice(1), '--ozone-platform=x11'], { detached: true, stdio: 'inherit' }).unref();
  return true;
}

// Linux: never wait for the screen to refresh. For a covered window that can take a second, and the face tracker would wait too.
if (process.platform === 'linux') app.commandLine.appendSwitch('disable-gpu-vsync');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');      // face tracking needs WebGL, also on a computer without a graphics chip
app.setAppUserModelId('io.github.manishhsuthar.focusx');      // Windows shows notices only for apps with a name

if (restartOnX11()) app.exit();
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (full) { showFull(); if (!state?.hoot.hidden) owl.showInactive(); } });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (e) => {
    if (quitting || !full) { quitting = true; return; }
    e.preventDefault();
    leave();
  });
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
    // Windows: our hidden page may hear what the computer plays, and gets its own picture with it, never your screen.
    session.defaultSession.setDisplayMediaRequestHandler((request, done) => {
      if (process.platform === 'win32' && !quitting && request.frame === full?.webContents.mainFrame) done({ video: request.frame, audio: 'loopback' }); else done({});
    });
    session.defaultSession.setPermissionCheckHandler((_wc, name, origin) => ours(origin) && allowed.has(name));

    if (STRAY) await bringHome(DATA, path.join(app.getPath('userData'), 'data')).catch((err) => console.error('Could not join the two study logs:', err.message));
    if (!await ensureServer()) {
      dialog.showErrorBox('focusX could not start', `Another program is using port ${PORT}. Close it, or restart the computer, then try again.`);
      quitting = true;
      return app.quit();
    }
    setInterval(ensureServer, 5000);
    try { LOGIN.refresh(); } catch { /* it can wait until the next start */ }
    anchor = loadAnchor();
    makeOwl();
    makeSky();
    makeFull();
    powerMonitor.on('resume', () => setTimeout(wakeUp, 1500));       // first let the screens come back
    for (const change of ['display-metrics-changed', 'display-removed']) screen.on(change, () => { if (!quitting) place(); });
  });
}
