#!/usr/bin/env python3
"""
DARKO Windows companion. Standard library only (Python 3.9+), no heavy dependencies.

Safety model
  * Only a fixed allowlist of operations exists. There is NO "run any command" operation.
  * Every file operation is confined to folders YOU allow with `allow-root`. Symlinks and ".." cannot escape.
  * Secret-looking files (.env, keys, .ssh, .git) are never read or written.
  * Operations that change files (write_file) are off until you enable them, and the server only sends
    them after you approved them in DARKO's Approval center.
  * The device token is only sent over https (or localhost for testing).
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import platform
import shutil
import secrets
import tempfile
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

HOME = Path(os.environ.get("DARKO_HOME") or (Path(os.environ.get("APPDATA") or Path.home()) / "DARKO"))
CONFIG_FILE = HOME / "config.json"
LOG_FILE = HOME / "companion.log"

MAX_READ = 100 * 1024
MAX_WRITE = 200 * 1024
MAX_BACKUP = 5 * 1024 * 1024
MAX_LIST = 200
MAX_OUT = 8000

ALLOWED_OPS = ("ping", "list_dir", "read_file", "git_status", "write_file")
DEFAULT_ENABLED = ["ping", "list_dir", "read_file", "git_status"]  # write_file must be enabled explicitly
PARAM_KEYS = {"ping": set(), "list_dir": {"path"}, "read_file": {"path"}, "git_status": {"path"}, "write_file": {"path", "content"}}

# Common credential stores and state directories are blocked even when a broad
# parent folder (for example the user's home directory) is explicitly allowed.
SECRET_DIRS = {
    ".ssh", ".git", ".gnupg", ".aws", ".azure", ".kube", ".docker",
    ".terraform", ".pulumi",
}
SECRET_PATHS = {
    (".config", "gcloud"),
    (".config", "gh"),
}
SECRET_NAMES = {
    "credentials", "credentials.json", "application_default_credentials.json",
    ".npmrc", ".pypirc", ".netrc", "secrets.json", "id_rsa", "id_ed25519",
    "known_hosts",
}
SECRET_SUFFIXES = (".pem", ".key", ".pfx", ".p12", ".kdbx", ".tfstate", ".tfstate.backup")


# ---------- safety helpers ----------
def _norm(p: str) -> str:
    return os.path.normcase(os.path.realpath(p))


def resolve_in_roots(path: str, roots: list[str]) -> str:
    """Return the real path if it is inside an allowed root, otherwise raise PermissionError."""
    if not isinstance(path, str) or not path or "\0" in path:
        raise ValueError("invalid path")
    expanded = os.path.expanduser(path)
    if not os.path.isabs(expanded):
        raise ValueError("path must be absolute")
    real = os.path.realpath(expanded)
    for root in roots:
        rr = _norm(root)
        try:
            if os.path.commonpath([os.path.normcase(real), rr]) == rr:
                return real
        except ValueError:  # different drives
            continue
    raise PermissionError("path is outside the folders you allowed")


def is_secret(real_path: str) -> bool:
    parts = [x.lower() for x in Path(real_path).parts]
    name = parts[-1] if parts else ""
    has_secret_path = any(
        tuple(parts[i:i + len(secret_path)]) == secret_path
        for secret_path in SECRET_PATHS
        for i in range(max(0, len(parts) - len(secret_path) + 1))
    )
    return (
        any(p in SECRET_DIRS for p in parts)
        or has_secret_path
        or name.startswith(".env")
        or name in SECRET_NAMES
        or name.startswith(("id_rsa", "id_ed25519"))
        or name.endswith(SECRET_SUFFIXES)
    )


# ---------- operations ----------
def op_ping(_cfg: dict, _p: dict) -> dict:
    return {"pong": True, "host": socket.gethostname(), "platform": platform.platform(), "time": time.time()}


def op_list_dir(cfg: dict, p: dict) -> dict:
    d = resolve_in_roots(p["path"], cfg["allowed_roots"])
    if is_secret(d):
        raise PermissionError("this location is protected")
    if not os.path.isdir(d):
        raise ValueError("not a folder")
    entries = []
    for name in sorted(os.listdir(d)):
        full = os.path.join(d, name)
        # Do not expose even filenames or sizes for known credential stores.
        if is_secret(full):
            continue
        isdir = os.path.isdir(full)
        entries.append({"name": name, "dir": isdir, "size": None if isdir else os.path.getsize(full)})
        if len(entries) >= MAX_LIST:
            break
    return {"path": d, "entries": entries}


def op_read_file(cfg: dict, p: dict) -> dict:
    f = resolve_in_roots(p["path"], cfg["allowed_roots"])
    if is_secret(f):
        raise PermissionError("this file is protected")
    if not os.path.isfile(f):
        raise ValueError("not a file")
    if os.path.getsize(f) > MAX_READ:
        raise ValueError(f"file is larger than {MAX_READ // 1024} KB")
    with open(f, "rb") as fh:
        return {"path": f, "content": fh.read().decode("utf-8", errors="replace")}


def op_git_status(cfg: dict, p: dict) -> dict:
    d = resolve_in_roots(p["path"], cfg["allowed_roots"])
    if not os.path.isdir(d):
        raise ValueError("not a folder")

    def run(args: list[str]) -> str:
        # Never allow repository/system config to launch an fsmonitor helper or use ambient config.
        env = os.environ.copy()
        env["GIT_CONFIG_NOSYSTEM"] = "1"
        env["GIT_CONFIG_GLOBAL"] = os.devnull
        env["GIT_OPTIONAL_LOCKS"] = "0"
        env["GIT_TERMINAL_PROMPT"] = "0"
        r = subprocess.run(
            ["git", "-c", "core.fsmonitor=false", "-c", "core.untrackedCache=false", "-c", "log.showSignature=false", "-C", d, *args],
            capture_output=True, text=True, timeout=15, shell=False, env=env,
        )
        return (r.stdout if r.returncode == 0 else r.stderr).strip()[:MAX_OUT]

    try:
        return {"path": d, "status": run(["status", "--short", "--branch"]), "recent_commits": run(["log", "-5", "--oneline"])}
    except FileNotFoundError:
        raise RuntimeError("git is not installed on this device")


def op_write_file(cfg: dict, p: dict) -> dict:
    f = resolve_in_roots(p["path"], cfg["allowed_roots"])
    content = p["content"]
    if not isinstance(content, str):
        raise ValueError("content must be text")
    data = content.encode("utf-8")
    if len(data) > MAX_WRITE:
        raise ValueError(f"content is larger than {MAX_WRITE // 1024} KB")
    if is_secret(f):
        raise PermissionError("this file is protected")
    if os.path.isdir(f):
        raise ValueError("path is a folder")
    if not os.path.isdir(os.path.dirname(f)):
        raise ValueError("the parent folder does not exist")
    backed_up = None
    if os.path.exists(f):
        original_size = os.path.getsize(f)
        if original_size > MAX_BACKUP:
            raise ValueError(f"existing file is larger than {MAX_BACKUP // (1024 * 1024)} MB; refusing to create a large backup")
        # Create a unique backup exclusively. Never follow or overwrite a pre-existing
        # .darko.bak symlink/hardlink planted in an allowed directory.
        backup = f + ".darko." + secrets.token_hex(8) + ".bak"
        backup_fd = os.open(backup, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(backup_fd, "wb") as dst, open(f, "rb") as src:
                shutil.copyfileobj(src, dst)
            backed_up = backup
        except Exception:
            try:
                os.unlink(backup)
            except OSError:
                pass
            raise

    # A random, exclusively-created temp file avoids following a planted .darko.tmp symlink.
    # If temp-file creation or replacement fails, remove the backup created for this attempt.
    tmp = None
    try:
        fd, tmp = tempfile.mkstemp(prefix=".darko-", suffix=".tmp", dir=os.path.dirname(f))
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
        os.replace(tmp, f)
        tmp = None
    except Exception:
        if tmp is not None:
            try:
                os.unlink(tmp)
            except OSError:
                pass
        if backed_up is not None:
            try:
                os.unlink(backed_up)
            except OSError:
                pass
        raise
    return {"path": f, "bytes": len(data), "backup": backed_up}


HANDLERS = {"ping": op_ping, "list_dir": op_list_dir, "read_file": op_read_file, "git_status": op_git_status, "write_file": op_write_file}


def execute(task: dict, cfg: dict) -> dict:
    """Run one task. Everything is checked here, independently of what the server says."""
    op = task.get("op")
    if op not in ALLOWED_OPS:
        raise PermissionError("unknown operation")
    if op not in cfg.get("enabled_ops", []):
        raise PermissionError(f"operation '{op}' is not enabled on this device")
    params = task.get("params") or {}
    if not isinstance(params, dict) or set(params) != PARAM_KEYS[op]:
        raise ValueError("unexpected or missing parameters")
    if op != "ping" and not cfg.get("allowed_roots"):
        raise PermissionError("no allowed folders configured (use allow-root)")
    return HANDLERS[op](cfg, params)


# ---------- config ----------
def load_config() -> dict:
    if not CONFIG_FILE.exists():
        raise SystemExit("Not registered yet. Run: darko_companion.py register --server URL --code CODE")
    try:
        cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise SystemExit("DARKO config is unreadable. Re-run device registration or restore config.json.") from exc
    if not isinstance(cfg, dict):
        raise SystemExit("DARKO config is invalid. Re-run device registration.")
    server, token = cfg.get("server"), cfg.get("token")
    roots, enabled = cfg.get("allowed_roots"), cfg.get("enabled_ops")
    if not isinstance(server, str) or not isinstance(token, str) or not 32 <= len(token) <= 100:
        raise SystemExit("DARKO config is missing valid server credentials. Re-register this device.")
    try:
        check_server(server)
    except SystemExit as exc:
        raise SystemExit("DARKO config has an invalid server URL. Re-register this device.") from exc
    if not isinstance(roots, list) or any(not isinstance(root, str) or not root for root in roots):
        raise SystemExit("DARKO config has an invalid folder allowlist.")
    if not isinstance(enabled, list) or any(op not in ALLOWED_OPS for op in enabled):
        raise SystemExit("DARKO config has an invalid operation allowlist.")
    return cfg


def save_config(cfg: dict) -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".config-", suffix=".tmp", dir=str(HOME))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(cfg, fh, indent=2)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, CONFIG_FILE)
        try:
            os.chmod(CONFIG_FILE, 0o600)  # best effort; Windows ACLs remain inherited from the user profile
        except OSError:
            pass
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


# ---------- network ----------
def check_server(url: str) -> str:
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise SystemExit("Invalid server URL")
    if u.scheme != "https" and u.hostname not in ("localhost", "127.0.0.1"):
        raise SystemExit("Refusing to send credentials over plain http. Use your https:// address.")
    return url.rstrip("/")


def api(server: str, path: str, token: str | None = None, body: dict | None = None) -> dict:
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(check_server(server) + path, data=data, headers=headers, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode())


# ---------- commands ----------
def cmd_register(a: argparse.Namespace) -> None:
    server = check_server(a.server)
    try:
        res = api(server, "/api/companion/register", body={"code": a.code, "name": a.name, "platform": platform.system()})
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Registration failed ({e.code}). The code may be wrong, used, or expired (they last 10 minutes).")
    save_config({"server": server, "token": res["token"], "allowed_roots": [], "enabled_ops": DEFAULT_ENABLED})
    print("Registered. Next: allow a folder, e.g.  darko_companion.py allow-root C:\\Users\\you\\projects")


def cmd_allow_root(a: argparse.Namespace) -> None:
    cfg = load_config()
    root = os.path.realpath(os.path.expanduser(a.path))
    if not os.path.isdir(root):
        raise SystemExit("That folder does not exist.")
    if root not in cfg["allowed_roots"]:
        cfg["allowed_roots"].append(root)
    save_config(cfg)
    print("Allowed folders:", *cfg["allowed_roots"], sep="\n  ")


def cmd_enable_op(a: argparse.Namespace) -> None:
    cfg = load_config()
    if a.op not in ALLOWED_OPS:
        raise SystemExit(f"Unknown operation. Choose from: {', '.join(ALLOWED_OPS)}")
    if a.disable:
        cfg["enabled_ops"] = [o for o in cfg["enabled_ops"] if o != a.op]
    elif a.op not in cfg["enabled_ops"]:
        cfg["enabled_ops"].append(a.op)
    save_config(cfg)
    print("Enabled operations:", ", ".join(cfg["enabled_ops"]))


def cmd_run(a: argparse.Namespace) -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(filename=LOG_FILE, level=logging.INFO, format="%(asctime)s %(message)s")
    cfg = load_config()
    delay = a.interval
    print(f"DARKO companion running. Polling every {a.interval}s. Press Ctrl+C to stop.")
    while True:
        try:
            tasks = api(cfg["server"], "/api/companion/poll", cfg["token"]).get("tasks", [])
            delay = a.interval
            for t in tasks:
                try:
                    result, ok, err = execute(t, cfg), True, None
                except Exception as e:  # report every failure back, never crash the loop
                    result, ok, err = None, False, str(e)[:400]
                logging.info("task %s op=%s ok=%s", t.get("id"), t.get("op"), ok)  # never log file contents
                api(cfg["server"], "/api/companion/result", cfg["token"], {"task_id": t["id"], "ok": ok, "result": result, "error": err})
        except urllib.error.HTTPError as e:
            if e.code == 401:
                raise SystemExit("This device was revoked or its token is invalid. Re-register it.")
            delay = min(delay * 2, 300)
            logging.info("server error %s; retrying in %ss", e.code, delay)
        except (urllib.error.URLError, TimeoutError, OSError):
            delay = min(delay * 2, 300)  # offline: back off, queued tasks stay on the server until we return
            logging.info("offline; retrying in %ss", delay)
        if a.once:
            return
        time.sleep(delay)


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser(description="DARKO Windows companion")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("register"); r.add_argument("--server", required=True); r.add_argument("--code", required=True); r.add_argument("--name", default=socket.gethostname()); r.set_defaults(fn=cmd_register)
    ar = sub.add_parser("allow-root"); ar.add_argument("path"); ar.set_defaults(fn=cmd_allow_root)
    eo = sub.add_parser("enable-op"); eo.add_argument("op"); eo.add_argument("--disable", action="store_true"); eo.set_defaults(fn=cmd_enable_op)
    ru = sub.add_parser("run"); ru.add_argument("--interval", type=int, default=30); ru.add_argument("--once", action="store_true"); ru.set_defaults(fn=cmd_run)
    a = p.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)