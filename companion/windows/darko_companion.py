#!/usr/bin/env python3
"""DARKO Windows Companion — local-only, approval-gated helper.

No shell execution, arbitrary file access, keystrokes, or remote polling.
Only supports opening a validated HTTPS URL after local console confirmation.
"""
from __future__ import annotations

import hmac
import ipaddress
import json
import os
import queue
import re
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = 48123
DASHBOARD_ORIGIN = os.environ.get(
    "DARKO_DASHBOARD_ORIGIN",
    "https://darko-git-phase-8-windows-companion-jobayerislam6743-9688.vercel.app",
)
PAIR_CODE = f"{secrets.randbelow(1_000_000):06d}"
PAIR_EXPIRES_AT = time.time() + 600
PAIR_USED = False
ACCESS_TOKEN: str | None = None
STATE_LOCK = threading.Lock()
PENDING: queue.Queue[tuple[str, str]] = queue.Queue()


def safe_https_url(value: object) -> str | None:
    if not isinstance(value, str) or len(value) > 2048:
        return None
    parsed = urlparse(value.strip())
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        return None
    try:
        if parsed.port not in (None, 443):
            return None
    except ValueError:
        return None
    host = parsed.hostname.lower().rstrip(".")
    if not re.fullmatch(r"[a-z0-9.-]{1,253}", host):
        return None
    if host == "localhost" or host.endswith(".localhost") or host.endswith(".local"):
        return None
    try:
        address = ipaddress.ip_address(host)
        if not address.is_global:
            return None
    except ValueError:
        if "." not in host or any(not part for part in host.split(".")):
            return None
    return parsed.geturl()


def approval_worker() -> None:
    while True:
        action_id, url = PENDING.get()
        try:
            print("\n[DARKO] Action requested: open website")
            print(f"        {url}")
            answer = input("        Allow this action? Type YES to approve: ").strip()
            if answer == "YES":
                webbrowser.open(url, new=2)
                print(f"[DARKO] Approved and opened. Request: {action_id}")
            else:
                print(f"[DARKO] Denied. Request: {action_id}")
        except EOFError:
            print("[DARKO] No interactive console; action denied.")
        finally:
            PENDING.task_done()


class Handler(BaseHTTPRequestHandler):
    server_version = "DARKO-Companion/0.1"

    def log_message(self, fmt: str, *args: object) -> None:
        print("[HTTP]", fmt % args)

    def _headers(self, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Access-Control-Allow-Origin", DASHBOARD_ORIGIN)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _json(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Access-Control-Allow-Origin", DASHBOARD_ORIGIN)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _origin_ok(self) -> bool:
        return self.headers.get("Origin") == DASHBOARD_ORIGIN

    def _read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 4096:
                return None
            value = json.loads(self.rfile.read(length))
            return value if isinstance(value, dict) else None
        except (ValueError, json.JSONDecodeError):
            return None

    def do_OPTIONS(self) -> None:
        if not self._origin_ok():
            self._json(403, {"error": "Origin not allowed."})
            return
        self._headers(204)

    def do_GET(self) -> None:
        if self.headers.get("Host") not in (f"{HOST}:{PORT}", f"localhost:{PORT}"):
            self._json(400, {"error": "Invalid host header."})
            return
        if self.path != "/health":
            self._json(404, {"error": "Not found."})
            return
        self._json(200, {"ok": True, "name": "DARKO Windows Companion", "mode": "local-only"})

    def do_POST(self) -> None:
        if self.headers.get("Host") not in (f"{HOST}:{PORT}", f"localhost:{PORT}"):
            self._json(400, {"error": "Invalid host header."})
            return
        if not self._origin_ok():
            self._json(403, {"error": "Origin not allowed."})
            return

        payload = self._read_json()
        if payload is None:
            self._json(400, {"error": "Invalid JSON body."})
            return

        if self.path == "/pair":
            global PAIR_USED, ACCESS_TOKEN
            supplied = payload.get("code")
            with STATE_LOCK:
                if PAIR_USED or time.time() > PAIR_EXPIRES_AT or not isinstance(supplied, str) or not hmac.compare_digest(supplied, PAIR_CODE):
                    self._json(401, {"error": "Pairing code is invalid, expired, or already used."})
                    return
                PAIR_USED = True
                ACCESS_TOKEN = secrets.token_urlsafe(32)
                token = ACCESS_TOKEN
            self._json(200, {"paired": True, "token": token, "scope": ["open_url"]})
            return

        if self.path == "/actions":
            auth = self.headers.get("Authorization", "")
            with STATE_LOCK:
                token_ok = ACCESS_TOKEN is not None and hmac.compare_digest(auth, "Bearer " + ACCESS_TOKEN)
            if not token_ok:
                self._json(401, {"error": "Pair this browser session first."})
                return
            if payload.get("action") != "open_url":
                self._json(403, {"error": "This companion action is not allowed."})
                return
            url = safe_https_url(payload.get("url"))
            if not url:
                self._json(400, {"error": "Only public HTTPS URLs on the default port are allowed."})
                return
            action_id = secrets.token_hex(8)
            PENDING.put((action_id, url))
            self._json(202, {"queued": True, "request_id": action_id, "message": "Confirm this action in the companion console."})
            return

        self._json(404, {"error": "Not found."})


def main() -> None:
    threading.Thread(target=approval_worker, daemon=True).start()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("DARKO Windows Companion")
    print(f"Local endpoint: http://{HOST}:{PORT}")
    print(f"Allowed dashboard origin: {DASHBOARD_ORIGIN}")
    print(f"One-time pairing code (expires in 10 minutes): {PAIR_CODE}")
    print("Allowed action: open a public HTTPS URL, only after typing YES here.")
    print("Press Ctrl+C to stop. No cloud polling or arbitrary command execution.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping DARKO companion…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
