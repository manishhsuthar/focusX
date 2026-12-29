// Lets focusX start by itself when you turn on the computer. The computer's own start list is the only place where this is
// noted, so it is always true, also after you changed it in the Task Manager or in the settings of your desktop.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** A path the way a .desktop file wants it: once for the command line, and once more for the file. */
export const quote = (file) => `"${file.replace(/[\\"`$]/g, '\\$&').replaceAll('%', '%%')}"`.replaceAll('\\', '\\\\');

/**
 * Desktops skip an entry when the program in TryExec is gone, so removing focusX leaves nothing broken behind.
 * env is there because they look for the first word before they decode it, and would not find a folder called "100%".
 */
export const entry = (program) => `[Desktop Entry]
Type=Application
Name=focusX
Comment=Your study friend appears when you turn on the computer
Exec=env ${quote(program)}
TryExec=${program.replaceAll('\\', '\\\\')}
Icon=focusx
Terminal=false
X-GNOME-Autostart-enabled=true
`;

/** Linux: a small file in ~/.config/autostart. */
export function linuxStartup(folder, program) {
  const file = path.join(folder, 'focusx.desktop');
  const read = () => (existsSync(file) ? readFileSync(file, 'utf8') : '');
  const get = () => { const text = read(); return !!text && !/^(Hidden=true|X-GNOME-Autostart-enabled=false)\s*$/m.test(text); };
  return {
    get,
    set(on) {
      if (!on) return rmSync(file, { force: true });
      mkdirSync(folder, { recursive: true });
      writeFileSync(file, entry(program));
    },
    /** You moved the AppImage or the folder: the entry follows at the next start. */
    refresh() { if (get() && read() !== entry(program)) this.set(true); },
  };
}

/** Windows keeps the list in the registry, and Electron knows how to write it. installer.nsh takes the entry away again. */
export function windowsStartup(app, args) {
  return {
    get: () => app.getLoginItemSettings({ path: process.execPath, args }).executableWillLaunchAtLogin,
    set(on) { if (on !== this.get()) app.setLoginItemSettings({ openAtLogin: on, enabled: on, name: 'focusX', path: process.execPath, args }); },
    refresh() {},
  };
}

export function startup(app, root, installed) {
  if (process.platform === 'win32') return windowsStartup(app, installed ? [] : [root]);
  const program = installed ? process.env.APPIMAGE || process.execPath : path.join(root, 'desktop/focusx');
  return linuxStartup(path.join(app.getPath('appData'), 'autostart'), program);
}
