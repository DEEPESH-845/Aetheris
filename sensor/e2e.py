"""Drives a running sensor over SSH and HTTP and checks what it sends. Usage: e2e.py SSH_PORT HTTP_PORT INGEST_PORT

Plays the Aetheris server on INGEST_PORT, so point AETHERIS_URL there with AETHERIS_KEY=test-key. Needs paramiko.
"""

import http.server
import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import paramiko

ssh_port, http_port, ingest_port = map(int, sys.argv[1:4])
events, refused = [], []


class Ingest(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        batch = json.loads(self.rfile.read(int(self.headers["Content-Length"])))["events"]
        assert self.path == "/api/ingest" and self.headers["Authorization"] == "Bearer test-key"
        first_real_batch = batch and not refused
        if first_real_batch:
            refused.extend(batch)  # the sensor must resend these
        else:
            events.extend(batch)
        self.send_response(503 if first_real_batch else 200)
        self.end_headers()
        self.wfile.write(b'{"stored":0,"dropped":0}')

    def log_message(self, *args):
        pass


threading.Thread(target=http.server.ThreadingHTTPServer(("0.0.0.0", ingest_port), Ingest).serve_forever, daemon=True).start()


def wait(what, check, seconds=25):
    end, last = time.time() + seconds, None
    while time.time() < end:
        try:
            if check():
                return
        except (OSError, paramiko.SSHException) as err:
            last = repr(err)
        time.sleep(0.5)
    raise SystemExit(f"timed out: {what}; last error {last}; {len(events)} events")


web = f"http://127.0.0.1:{http_port}"
wait("http decoy", lambda: urllib.request.urlopen(f"{web}/admin?x=1", timeout=3).status == 200)
try:
    urllib.request.urlopen(f"{web}/login", urllib.parse.urlencode({"username": "admin", "password": "hunter2"}).encode(), timeout=3)
    raise SystemExit("login must fail")
except urllib.error.HTTPError as err:
    assert err.code == 401
try:
    urllib.request.urlopen(f"{web}/", b"x" * 200_000, timeout=5)
    raise SystemExit("oversized body must be refused")
except OSError:
    pass


def ssh_login():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect("127.0.0.1", ssh_port, "root", "s3cret", timeout=5, look_for_keys=False, allow_agent=False)
    try:
        # A shell, not exec_command: Cowrie closes an exec channel before Paramiko has read the reply.
        shell = c.invoke_shell()
        shell.settimeout(5)
        shell.send(b"uname -a\n")
        output = b""
        while b"GNU/Linux" not in output:
            chunk = shell.recv(4096)
            assert chunk, output
            output += chunk
    finally:
        c.close()
    return True


wait("ssh decoy", ssh_login)
wait("disconnect", lambda: any(e["kind"] == "disconnect" and e["protocol"] == "ssh" for e in events))
seen = {(e["protocol"], e["kind"]) for e in events}
assert {("http", "connect"), ("http", "http"), ("http", "login_failed"), ("ssh", "connect"), ("ssh", "login_success"), ("ssh", "command")} <= seen, seen
assert {e["id"] for e in refused} <= {e["id"] for e in events}, "refused batch was not resent"
assert len({e["id"] for e in events}) == len(events)
assert any(e["data"].get("input") == "uname -a" for e in events)
assert any(e["data"].get("password") == "hunter2" for e in events)
print("ok", len(events), "events")
