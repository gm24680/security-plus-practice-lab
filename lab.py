"""Build a clean source archive and optionally run the practice site on localhost."""
import argparse
import storage
import threading
import functools
import gzip
import http.server
import io
import os
from pathlib import Path
import tarfile

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "dist"
PROJECT = "security-plus-lab"
BUNDLE = WEB / (PROJECT + ".tar.gz")

# An explicit allowlist keeps browser state, credentials and Git metadata out.
FILES = (
    "docs/practice.png", "migrate.mjs", "tests/migration.test.mjs",
    "storage.py", "catalog.json", "dist/sync.mjs", "tests/test_api.py", "tests/browser.py", "tests/fixture.py", "README.md", "lab.py", "tests/practice.test.mjs",
    "dist/index.html", "dist/style.css", "dist/app.mjs", "dist/bank.mjs",
    "dist/engine.mjs", "dist/icons.mjs", "dist/flashcards.mjs", "dist/mark.svg", "dist/hero.svg",
    "dist/exam-attempts.mjs", "dist/messer-pdf.mjs", "dist/practice-exams.mjs",
    "dist/practice-exams.css", "dist/vendor/pdfjs/LICENSE",
    "dist/vendor/pdfjs/pdf.min.mjs", "dist/vendor/pdfjs/pdf.worker.min.mjs",
    "tests/exams.test.mjs",
)


def package_source():
    payload = io.BytesIO()
    with tarfile.open(fileobj=payload, mode="w") as archive:
        for name in FILES:
            data = (ROOT / name).read_bytes()
            item = tarfile.TarInfo(PROJECT + "/" + name)
            item.size = len(data)
            item.mode = 0o644
            archive.addfile(item, io.BytesIO(data))
    compressed = gzip.compress(payload.getvalue(), mtime=0)
    tmp = BUNDLE.with_suffix(".tmp")
    tmp.write_bytes(compressed)
    os.replace(tmp, BUNDLE)
    print(f"Packaged {len(FILES)} files in {BUNDLE.name}")


class LabHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".gz": "application/gzip",
    }


    def end_headers(self):
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        super().end_headers()

    def reply(self, code, body=b"", mime="application/json", rev=None, saved=None):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        if rev:
            self.send_header("X-Revision", rev)
            self.send_header("X-Saved", str(saved))
        if mime == "application/pdf":
            self.send_header("Content-Disposition", "attachment")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def allowed(self):
        host = self.headers.get("Host", "")
        port = self.server.server_port
        local = host in (f"127.0.0.1:{port}", f"localhost:{port}")
        local = local and not any(h in self.headers for h in ("X-Forwarded-For", "Tailscale-User-Login", "X-Forwarded-Proto"))
        remote = (host == getattr(self.server, "public_host", None)
                  and self.headers.get_all("Tailscale-User-Login") == [self.server.owner])
        # External links and in-app browsers may navigate to the public
        # entry point. Keep API, asset and write checks unchanged.
        if (self.command == "GET" and self.path.split("?", 1)[0] in ("/", "/index.html")
                and self.headers.get("Sec-Fetch-Mode") == "navigate"
                and self.headers.get("Sec-Fetch-Dest") == "document"):
            return local or remote
        origin = ("http://" if local else "https://") + host
        return ((local or remote) and self.headers.get("Origin", origin) == origin
                and self.headers.get("Sec-Fetch-Site", "none") in ("same-origin", "none"))

    def do_GET(self):
        if not self.allowed():
            return self.reply(403)
        if self.path.startswith("/api/"):
            return storage.api(self, False)
        return super().do_GET()

    def do_HEAD(self):
        if not self.allowed():
            return self.reply(403)
        return super().do_HEAD()

    def do_POST(self):
        if not self.allowed() or self.headers.get("X-Lab") != "1":
            return self.reply(403)
        try:
            storage.api(self, True)
        except (ValueError, TypeError, KeyError, AttributeError, RecursionError, OverflowError):
            self.reply(400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package-only", action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    package_source()
    if args.package_only:
        return
    os.umask(0o077)
    storage.init()
    handler = functools.partial(LabHandler, directory=str(WEB))
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        access = storage.DATA / "access"
        if access.exists():
            server.public_host, server.owner = access.read_text().split()
        threading.Thread(target=storage.schedule, daemon=True).start()
        print(f"Serving on http://127.0.0.1:{server.server_port}/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Stopped.")


if __name__ == "__main__":
    main()
