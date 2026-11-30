#!/usr/bin/env python3
"""
Development server for Working Dog Brewery.

Use this instead of `python3 -m http.server`.

WHY THIS EXISTS

The built-in server does not tell the browser how long it may keep a file.
With no instruction, browsers guess — and they guess generously. The result
is that you edit a .js file, reload, and see your OLD code, with no hint
that anything is wrong. That wastes an afternoon the first time it happens.

This server adds one instruction to every response: "do not keep this".
Every reload then fetches the real file, so what you see is always what is
on disk.

This is a DEVELOPMENT tool only. The real app, once published to GitHub
Pages in Step 12, wants the opposite — it caches aggressively so it works
with no internet. That caching is the service worker's job, built in
Step 11.

RUN IT

    python3 serve.py

Then open http://localhost:8000 and press Control-C here to stop.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = 8000


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Serves files exactly like the built-in server, but forbids caching."""

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # The default logs every single request, which buries anything
        # worth reading. Only mention what went wrong.
        status = str(args[1]) if len(args) > 1 else ""
        if status.startswith("4") or status.startswith("5"):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    print("Working Dog Brewery")
    print(f"  http://localhost:{PORT}")
    print("  Files are never cached, so a plain reload always shows your latest edit.")
    print("  Press Control-C to stop.\n")

    try:
        ThreadingHTTPServer(("", PORT), NoCacheHandler).serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
