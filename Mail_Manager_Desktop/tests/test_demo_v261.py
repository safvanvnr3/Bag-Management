"""v2.6.1 --demo (test link through GitHub Codespaces): same-site requests only, own data folder, DEMO label."""
import json, socket, subprocess, sys, tempfile, time, unittest, urllib.request, urllib.error
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]


class DemoTests(unittest.TestCase):
    def test_demo_origin_check_and_label(self):
        with tempfile.TemporaryDirectory() as td:
            port = free_port()
            p = subprocess.Popen([sys.executable, str(ROOT / 'server.py'), '--demo', '--port', str(port), '--data-dir', td], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            try:
                self.assertIn('DEMO MODE (test data only): http://127.0.0.1:%d/' % port, p.stdout.readline())
                def call(headers):
                    req = urllib.request.Request('http://127.0.0.1:%d/api' % port, json.dumps({'action': 'whoami'}).encode(), {'Content-Type': 'application/json', **headers})
                    try:
                        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read())
                    except urllib.error.HTTPError as e: return e.code, None
                st, body = call({})
                self.assertEqual(st, 200); self.assertTrue(body['version'].endswith('DEMO (test data only)'))
                self.assertEqual(call({'X-Forwarded-Host': 'abc-8080.app.github.dev', 'Origin': 'https://abc-8080.app.github.dev'})[0], 200)
                self.assertEqual(call({'Origin': 'https://evil.example'})[0], 403)
                self.assertEqual(call({'X-Forwarded-Host': 'abc-8080.app.github.dev', 'Origin': 'https://other-8080.app.github.dev'})[0], 403)
                with urllib.request.urlopen('http://127.0.0.1:%d/' % port) as r: self.assertIn(b'<!doctype html>', r.read(40))
                self.assertTrue((Path(td) / 'mail-manager-v3.sqlite').exists())
            finally:
                p.kill(); p.wait(); p.stdout.close()

    def test_demo_refuses_real_data_folder(self):
        import os
        env = dict(os.environ, LOCALAPPDATA=tempfile.gettempdir())
        r = subprocess.run([sys.executable, str(ROOT / 'server.py'), '--demo', '--port', str(free_port()), '--data-dir', str(Path(tempfile.gettempdir()) / 'TirurMailManager2')], capture_output=True, text=True, env=env, timeout=30)
        self.assertNotEqual(r.returncode, 0); self.assertIn('never uses the real data folder', r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()
