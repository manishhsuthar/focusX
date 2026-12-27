#!/usr/bin/env python3
"""focusX local server. Serves the app, saves your study log, relays YouTube status.

Only listens on this computer (127.0.0.1). Uses nothing but the standard library.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from datetime import date
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_BODY = 32 * 1024 * 1024

# connect-src 'self' is what keeps the camera private: the browser itself refuses
# to let any script here (including the face-tracking library, which tries to send
# usage stats to Google) talk to anything except this server.
CSP = "; ".join([
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
])


class Store:
    """The study log: one JSON file, replaced atomically, with one backup per day."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.path = self.folder / "focusx.json"
        self.lock = threading.Lock()

    def read(self):
        if not self.path.exists():
            return {"rev": 0}
        return json.loads(self.path.read_text("utf-8"))

    def write(self, doc):
        """Save doc if it is based on the newest version. Returns (ok, rev)."""
        with self.lock:
            current = self.read().get("rev", 0)
            if doc.get("rev") != current:
                return False, current
            doc["rev"] = current + 1
            self.folder.mkdir(parents=True, exist_ok=True)
            backup = self.folder / f"backup-{date.today().isoformat()}.json"
            if self.path.exists() and not backup.exists():
                shutil.copy2(self.path, backup)
            tmp = self.path.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.path)
            return True, doc["rev"]


class Relay:
    """Passes short-lived status between the app tab and the YouTube extension."""

    def __init__(self):
        self.live = ({"running": False}, 0.0)
        self.youtube = ({"state": "none"}, 0.0)

    @staticmethod
    def fresh(entry, seconds, default):
        value, at = entry
        return value if time.monotonic() - at < seconds else default

    def get_live(self):
        return self.fresh(self.live, 12, {"running": False})

    def get_youtube(self):
        return self.fresh(self.youtube, 6, {"state": "none"})


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript",
        ".wasm": "application/wasm", ".task": "application/octet-stream",
        ".tflite": "application/octet-stream",
    }

    def __init__(self, *args, store, relay, **kwargs):
        self.store, self.relay = store, relay
        super().__init__(*args, **kwargs)

    # -- safety -----------------------------------------------------------
    def allowed(self, writing):
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if host not in ("127.0.0.1", "localhost"):
            return False  # another site pointing its own domain at this computer
        # Other websites cannot add this header without a permission we never give.
        return not writing or self.headers.get("X-FocusX") == "1"

    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if not self.path.startswith("/vendor/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # -- helpers ----------------------------------------------------------
    def reply(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        size = int(self.headers.get("Content-Length") or 0)
        if not 0 < size <= MAX_BODY:
            raise ValueError("bad size")
        doc = json.loads(self.rfile.read(size))
        if not isinstance(doc, dict):
            raise ValueError("expected an object")
        return doc

    # -- routes -----------------------------------------------------------
    def do_GET(self):
        if not self.allowed(writing=False):
            return self.reply(403, {"error": "forbidden"})
        if self.path == "/api/data":
            try:
                return self.reply(200, self.store.read())
            except ValueError:
                return self.reply(500, {"error": f"{self.store.path} is damaged. Restore a backup from the same folder."})
        if self.path == "/api/live":
            return self.reply(200, self.relay.get_live())
        return super().do_GET()

    def do_PUT(self):
        if not self.allowed(writing=True):
            self.close_connection = True
            return self.reply(403, {"error": "forbidden"})
        try:
            doc = self.body()
        except ValueError:
            self.close_connection = True
            return self.reply(400, {"error": "bad request"})
        if self.path == "/api/data":
            ok, rev = self.store.write(doc)
            return self.reply(200 if ok else 409, {"rev": rev})
        if self.path == "/api/live":
            self.relay.live = (doc, time.monotonic())
            return self.reply(200, {"youtube": self.relay.get_youtube()})
        if self.path == "/api/youtube":
            self.relay.youtube = (doc, time.monotonic())
            return self.reply(200, self.relay.get_live())
        return self.reply(404, {"error": "not found"})

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, *args):
        pass


def make_server(port, data_dir):
    handler = partial(Handler, directory=str(ROOT / "web"), store=Store(data_dir), relay=Relay())
    ThreadingHTTPServer.allow_reuse_address = True
    return ThreadingHTTPServer(("127.0.0.1", port), handler)


def main():
    ap = argparse.ArgumentParser(description="focusX study tracker")
    ap.add_argument("--port", type=int, default=4747)
    ap.add_argument("--data", default=str(ROOT / "data"), help="folder for your study log")
    ap.add_argument("--no-open", action="store_true", help="do not open the browser")
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}/"
    try:
        server = make_server(args.port, args.data)
    except OSError:
        print(f"Port {args.port} is busy. focusX may already be running: {url}")
        if not args.no_open:
            subprocess.Popen(["xdg-open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return 1
    print(f"focusX is running at {url}\nYour study log: {args.data}/focusx.json\nPress Ctrl+C to stop.")
    if not args.no_open:
        subprocess.Popen(["xdg-open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped. Your log is saved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
