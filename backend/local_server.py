"""Tiny local HTTP server wrapping api_lambda.handler for local dev & demo testing."""

from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import api_lambda  # noqa: E402


class Handler(BaseHTTPRequestHandler):
    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        qs = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length > 0 else ""

        event = {
            "requestContext": {"http": {"method": method, "path": parsed.path}},
            "queryStringParameters": qs,
            "body": body,
        }
        res = api_lambda.handler(event, None)
        self.send_response(res["statusCode"])
        for k, v in res.get("headers", {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(res["body"].encode("utf-8"))

    def do_GET(self) -> None:  # noqa: N802
        self._dispatch("GET")

    def do_POST(self) -> None:  # noqa: N802
        self._dispatch("POST")

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._dispatch("OPTIONS")

    def log_message(self, format: str, *args: object) -> None:
        print(f"[local-api] {format % args}")


if __name__ == "__main__":
    port = 8787
    print(json.dumps({"listening": f"http://127.0.0.1:{port}", "note": "Uses live Open-Meteo or replay modes"}))
    HTTPServer(("127.0.0.1", port), Handler).serve_forever()
