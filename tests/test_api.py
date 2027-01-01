import functools
import http.client
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
import lab
import storage


class Lab(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        storage.DATA = Path(tmp.name)
        storage.DB = storage.DATA / 'lab.sqlite3'
        storage.init()
        handler = functools.partial(lab.LabHandler, directory=str(lab.WEB))
        self.server = lab.http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        self.server.public_host = 'lab.test:8443'
        self.server.owner = 'owner'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.port = self.server.server_port

    def request(self, path='/api/state', body=None, **headers):
        conn = http.client.HTTPConnection('127.0.0.1', self.port)
        conn.request('GET' if body is None else 'POST', path, body, headers)
        r = conn.getresponse()
        result = r.status, r.read(), r.getheader('X-Revision')
        conn.close()
        return result

    def test_access(self):
        self.assertEqual(self.request(Host='lab.test:8443')[0], 403)
        login = {'Tailscale-User-Login': 'owner'}
        self.assertEqual(self.request(Host='lab.test:8443', **login)[0], 200)
        nav = {'Sec-Fetch-Site':'cross-site', 'Sec-Fetch-Mode':'navigate', 'Sec-Fetch-Dest':'document'}
        self.assertEqual(self.request('/', Host='lab.test:8443', **login, **nav)[0], 200)
        self.assertEqual(self.request('/', Host='lab.test:8443', **nav)[0], 403)
        self.assertEqual(self.request(Host='lab.test:8443', **login, **nav)[0], 403)
        self.assertEqual(self.request(Host='evil.test', **login)[0], 403)
        self.assertEqual(self.request(Origin='https://evil.test')[0], 403)
        self.assertEqual(self.request('/private/lab.sqlite3')[0], 404)
        self.assertEqual(self.request(body='{}')[0], 403)

    def test_revision_and_backup(self):
        headers = {'If-Match': self.request()[2], 'X-Lab': '1', 'Content-Type': 'application/json'}
        self.assertEqual(self.request(body='{}', **headers)[0], 400)
        headers['Content-Type'] = 'application/pdf'
        self.assertEqual(self.request('/api/book', b'bad', **headers)[0], 400)
        pdf = b'%PDF-1.7\nprivate fixture\n%%EOF'
        self.assertEqual(self.request('/api/book', pdf, **headers)[0], 200)
        self.assertEqual(self.request('/api/book', pdf, **headers)[0], 409)
        self.assertEqual(self.request('/api/book')[1], pdf)
        storage.backup()
        folder = storage.DATA / 'backups'
        (folder / '2000-01-01.sqlite3').touch()
        storage.backup()
        backups = list(folder.glob('*.sqlite3'))
        self.assertEqual(len(backups), 1)
        with sqlite3.connect(backups[0]) as db:
            self.assertEqual(db.execute('SELECT pdf FROM book').fetchone()[0], pdf)
