import http.client
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.srv = server.make_server(0, self.tmp.name)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.tmp.cleanup()

    def call(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        h = {"X-FocusX": "1"} if headers is None else headers
        c.request(method, path, None if body is None else json.dumps(body), h)
        r = c.getresponse()
        data = r.read()
        c.close()
        return r, data

    def test_saves_and_refuses_stale_writes(self):
        self.assertEqual(json.loads(self.call("GET", "/api/data")[1]), {"rev": 0})
        r, data = self.call("PUT", "/api/data", {"rev": 0, "subjects": [{"name": "Физика"}]})
        self.assertEqual((r.status, json.loads(data)["rev"]), (200, 1))
        self.assertEqual(self.call("PUT", "/api/data", {"rev": 0, "subjects": []})[0].status, 409)
        self.assertEqual(json.loads(self.call("GET", "/api/data")[1])["subjects"][0]["name"], "Физика")

    def test_keeps_a_daily_backup(self):
        for rev in range(3):
            self.call("PUT", "/api/data", {"rev": rev, "n": rev})
        backups = list(Path(self.tmp.name).glob("backup-*.json"))
        self.assertEqual(len(backups), 1)
        self.assertEqual(json.loads(backups[0].read_text())["n"], 0)

    def test_blocks_other_sites(self):
        self.assertEqual(self.call("PUT", "/api/data", {"rev": 0}, headers={})[0].status, 403)
        self.assertEqual(self.call("GET", "/api/data", headers={"Host": "evil.example"})[0].status, 403)

    def test_page_cannot_reach_the_internet(self):
        r, _ = self.call("GET", "/vision-worker.js")
        self.assertEqual(r.status, 200)
        self.assertIn("connect-src 'self'", r.getheader("Content-Security-Policy"))

    def test_only_serves_the_web_folder(self):
        for path in ("/../server.py", "/%2e%2e/server.py", "/vendor/"):
            self.assertEqual(self.call("GET", path)[0].status, 404, path)

    def test_youtube_relay(self):
        self.assertEqual(json.loads(self.call("GET", "/api/live")[1]), {"running": False})
        self.call("PUT", "/api/youtube", {"state": "asking"})
        _, data = self.call("PUT", "/api/live", {"running": True, "subject": "Physics"})
        self.assertEqual(json.loads(data)["youtube"]["state"], "asking")
        self.assertEqual(json.loads(self.call("GET", "/api/live")[1])["subject"], "Physics")

    def test_rejects_junk(self):
        self.assertEqual(self.call("PUT", "/api/data", [1])[0].status, 400)
        self.assertEqual(self.call("PUT", "/api/nope", {"a": 1})[0].status, 404)


if __name__ == "__main__":
    unittest.main()
