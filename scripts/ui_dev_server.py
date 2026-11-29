"""Serve the Orchard UI in a normal browser with sample (demo) data, for UI work.

    python scripts/ui_dev_server.py        then open http://localhost:8765

The page talks to the same Api class the desktop app uses, over HTTP instead of
pywebview. File pickers return a temporary folder and nothing is opened on the PC.
"""

from __future__ import annotations

import json
import mimetypes
import queue
import sys
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from orchard.app import UI_DIR, Api  # noqa: E402
from orchard.demo import DemoDeviceManager  # noqa: E402
from orchard.settings import Settings  # noqa: E402

PORT = 8765
events: "queue.Queue[tuple[str, object]]" = queue.Queue()
scratch = Path(tempfile.mkdtemp(prefix="orchard-dev-"))

SHIM = """
window.pywebview = { api: new Proxy({}, { get: (_, name) => (...args) =>
  fetch('/api/' + name, { method: 'POST', body: JSON.stringify(args) }).then(r => r.json()) }) };
(async function poll() {
  for (;;) {
    try {
      const evs = await (await fetch('/events')).json();
      for (const [n, p] of evs) window.__orchardEvent && window.__orchardEvent(n, p);
    } catch (e) { await new Promise(r => setTimeout(r, 1000)); }
  }
})();
"""


class FakeWindow:
    def create_file_dialog(self, dialog_type=None, **kwargs):
        if kwargs.get("save_filename"):
            return str(scratch / kwargs["save_filename"])
        return (str(scratch),)


class DevApi(Api):
    def open_path(self, path: str):  # never open Explorer from the dev server
        return {"ok": True, "data": True}


settings = Settings()
manager = DemoDeviceManager(lambda name, payload: events.put((name, payload)), settings)
api = DevApi(manager, settings, demo=True)
api._window = FakeWindow()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, body: bytes, content_type: str, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/events":
            items = []
            deadline = time.monotonic() + 1.0
            while time.monotonic() < deadline and not items:
                try:
                    items.append(events.get(timeout=0.2))
                except queue.Empty:
                    pass
            while not events.empty():
                items.append(events.get_nowait())
            return self._send(json.dumps(items).encode(), "application/json")
        if path == "/__shim.js":
            return self._send(SHIM.encode(), "text/javascript")
        name = "index.html" if path in ("", "/") else path.lstrip("/")
        file = (UI_DIR / name).resolve()
        if UI_DIR not in file.parents or not file.is_file():
            return self._send(b"not found", "text/plain", 404)
        body = file.read_bytes()
        if name == "index.html":
            body = body.replace(b'<script src="app.js">', b'<script src="/__shim.js"></script><script src="app.js">')
        self._send(body, mimetypes.guess_type(name)[0] or "application/octet-stream")

    def do_POST(self):
        name = self.path.rsplit("/", 1)[-1]
        args = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"[]")
        method = getattr(api, name, None)
        if name.startswith("_") or not callable(method):
            return self._send(b'{"ok":false,"error":"unknown method"}', "application/json", 404)
        result = method(*args)
        self._send(json.dumps(result).encode(), "application/json")


if __name__ == "__main__":
    manager.start()
    print(f"Orchard UI with demo data: http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
