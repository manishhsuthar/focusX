#!/bin/sh
# Installs focusX as a desktop app for you only, no password needed. Take it away again with: desktop/install.sh --remove
set -e
here="$(dirname "$(readlink -f "$0")")"
share="${XDG_DATA_HOME:-$HOME/.local/share}"
entry="$share/applications/focusx.desktop"
icon="$share/icons/hicolor/256x256/apps/focusx.png"
command="$HOME/.local/bin/focusx"
login="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/focusx.desktop"

refresh() {
  update-desktop-database "$share/applications" 2>/dev/null || true
  gtk-update-icon-cache -qt "$share/icons/hicolor" 2>/dev/null || true
}

if [ "$1" = "--remove" ]; then
  rm -f "$entry" "$icon"
  if [ -L "$command" ]; then rm "$command"; fi
  if grep -qF "TryExec=$here/focusx" "$login" 2>/dev/null; then rm "$login"; fi
  refresh
  echo "focusX is no longer in your apps. Your study log is still in $(dirname "$here")/data."
  exit 0
fi

if ! command -v electron >/dev/null && [ ! -x "$here/node_modules/.bin/electron" ]; then
  command -v npm >/dev/null || { echo "Please install electron or npm first." >&2; exit 1; }
  echo "Downloading Electron (about 120 MB)..."
  npm install --prefix "$here" --no-save --no-package-lock electron
fi

mkdir -p "$(dirname "$entry")" "$(dirname "$icon")" "$(dirname "$command")"
cp "$here/icon.png" "$icon"
if [ ! -e "$command" ] || [ -L "$command" ]; then ln -sf "$here/focusx" "$command"; fi
cat > "$entry" <<END
[Desktop Entry]
Type=Application
Name=focusX
Comment=Study with a small friend who watches over you
Exec="$here/focusx"
Icon=focusx
Terminal=false
Categories=Education;Utility;
Keywords=study;focus;exam;pomodoro;hoot;
StartupWMClass=focusx
END
refresh
echo "Done. Open your apps, search for focusX and click it. Keep this folder where it is: $(dirname "$here")"
