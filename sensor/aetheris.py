"""Cowrie output plugin for Aetheris: ships decoy events in batches and runs the HTTP decoy."""

from __future__ import annotations

import json
import os
import time
import uuid
from collections import deque
from io import BytesIO

from twisted.internet import reactor, task
from twisted.logger import Logger
from twisted.web import client, http, resource, server
from twisted.web.http_headers import Headers

import cowrie.core.output
from cowrie.core import https

BATCH = 100
FLUSH_SECONDS = 3
HEARTBEAT_SECONDS = 60
# shortcut: events wait in memory only and the oldest go first, move to disk if outages outlast this buffer
MAX_QUEUED = 20_000
HTTP_IDLE_SECONDS = 600
MAX_HTTP_SESSIONS = 5_000
MAX_BODY = 16_384

KINDS = {
    "cowrie.session.connect": "connect",
    "cowrie.login.success": "login_success",
    "cowrie.login.failed": "login_failed",
    "cowrie.command.input": "command",
    "cowrie.session.file_download": "file",
    "cowrie.session.file_download.failed": "file",
    "cowrie.session.file_upload": "file",
    "cowrie.session.closed": "disconnect",
}

LOGIN_PAGE = b"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sign in</title></head>
<body><h1>Administration</h1>%s<form method="post" action="/login"><p><label>Username <input name="username"></label></p>
<p><label>Password <input name="password" type="password"></label></p><button>Sign in</button></form></body></html>"""


def clip(value, size):
    return str(value)[:size]


def partial_body(failure):
    """Twisted reports a body without a Content-Length as partial; it is still the body."""
    failure.trap(client.PartialDownloadError)
    return failure.value.response


class DecoyRequest(server.Request):
    """Bounds request bodies: Twisted would otherwise spool them to disk without limit."""

    received = 0

    def handleContentChunk(self, data):
        self.received += len(data)
        if self.received > MAX_BODY:
            self.channel.loseConnection()
            return
        super().handleContentChunk(data)


class LoginDecoy(resource.Resource):
    isLeaf = True

    def __init__(self, output):
        super().__init__()
        self.output = output

    def render(self, request):
        ip = request.getClientAddress().host
        self.output.http_hit(ip, request)
        request.setHeader(b"Server", b"nginx")
        request.setHeader(b"Content-Type", b"text/html; charset=utf-8")
        if request.method == b"POST":
            request.setResponseCode(401)
            return LOGIN_PAGE % b"<p>Invalid username or password.</p>"
        return LOGIN_PAGE % b""


class Output(cowrie.core.output.Output):
    _log = Logger()

    def start(self):
        url, key = os.environ.get("AETHERIS_URL", ""), os.environ.get("AETHERIS_KEY", "")
        if not url.startswith(("https://", "http://localhost", "http://127.0.0.1")) or not key:
            # SystemExit gets past Cowrie's plugin loader, which would otherwise run on without reporting anything.
            raise SystemExit("aetheris: set AETHERIS_URL (https) and AETHERIS_KEY")
        self.url = url.rstrip("/").encode() + b"/api/ingest"
        self.key = key.encode()
        self.agent = client.Agent(reactor, https.policy(True), connectTimeout=10)
        self.queue = deque(maxlen=MAX_QUEUED)
        self.protocols = {}
        self.http_sessions = {}
        self.sending = None
        self.last_sent = 0.0
        self.retry_at = 0.0
        self.failures = 0

        site = server.Site(LoginDecoy(self), requestFactory=DecoyRequest, timeout=30)
        site.displayTracebacks = False
        site.log = lambda request: None
        self.port = reactor.listenTCP(int(os.environ.get("AETHERIS_HTTP_PORT", "8080")), site)
        self.loop = task.LoopingCall(self.tick)
        self.loop.start(FLUSH_SECONDS)

    def stop(self):
        # Cowrie calls this after the reactor stopped, so there is nothing left to send with.
        if self.queue:
            self._log.warn("aetheris: {n} events not delivered at shutdown", n=len(self.queue))

    def write(self, event):
        kind = KINDS.get(event["eventid"])
        if not kind:
            return
        session = event["session"]
        if kind == "connect":
            self.protocols[session] = "telnet" if event.get("protocol") == "telnet" else "ssh"
        data = {k: clip(event[k], n) for k, n in (("username", 256), ("password", 256), ("input", 2000), ("url", 2000)) if event.get(k)}
        if event.get("shasum"):
            data["sha256"] = clip(event["shasum"], 64)
        self.add(session, self.protocols.get(session, "ssh"), event["src_ip"], kind, data, event["time"])
        if kind == "disconnect":
            self.protocols.pop(session, None)

    def add(self, session, protocol, ip, kind, data=None, when=None):
        # The id is fixed at capture, so resending after a lost response cannot duplicate the event.
        self.queue.append({
            "id": uuid.uuid4().hex, "session": session, "protocol": protocol, "ip": ip,
            "ts": int((when or time.time()) * 1000), "kind": kind, "data": data or {},
        })

    def http_hit(self, ip, request):
        now = time.time()
        known = self.http_sessions.pop(ip, None)
        if not known:
            known = [f"http-{uuid.uuid4().hex[:16]}", now]
            self.add(known[0], "http", ip, "connect")
            if len(self.http_sessions) >= MAX_HTTP_SESSIONS:
                self.close_http(next(iter(self.http_sessions)))
        known[1] = now
        self.http_sessions[ip] = known  # reinserted last, so the dict stays ordered by last use

        def text(raw, size):
            return clip((raw or b"").decode("utf-8", "replace"), size)

        self.add(known[0], "http", ip, "http", {
            "method": text(request.method, 16), "path": text(request.uri, 2000),
            "userAgent": text(request.getHeader(b"user-agent"), 500),
        })
        if request.method == b"POST" and b"password" in request.args:
            self.add(known[0], "http", ip, "login_failed", {
                "username": text(request.args.get(b"username", [b""])[0], 256),
                "password": text(request.args[b"password"][0], 256),
            })

    def close_http(self, ip):
        session, last = self.http_sessions.pop(ip)
        self.add(session, "http", ip, "disconnect", when=last)

    def tick(self):
        now = time.time()
        for ip in [ip for ip, s in self.http_sessions.items() if now - s[1] > HTTP_IDLE_SECONDS]:
            self.close_http(ip)
        if self.sending or now < self.retry_at or (not self.queue and now - self.last_sent < HEARTBEAT_SECONDS):
            return
        self.sending = [self.queue.popleft() for _ in range(min(BATCH, len(self.queue)))]
        d = self.agent.request(
            b"POST", self.url,
            Headers({b"Authorization": [b"Bearer " + self.key], b"Content-Type": [b"application/json"], b"User-Agent": [b"aetheris-sensor"]}),
            client.FileBodyProducer(BytesIO(json.dumps({"events": self.sending}).encode())),
        )
        d.addCallback(lambda res: client.readBody(res).addErrback(partial_body).addCallback(lambda body: (res.code, body)))
        d.addTimeout(20, reactor)
        d.addCallback(self.answered)
        # Any failure, a surprise in answered() included, must put the batch back or nothing is ever sent again.
        d.addErrback(lambda failure: self.retry(failure.getErrorMessage()))

    def answered(self, result):
        code, body = result
        if code == http.OK:
            # A 200 that is not our JSON (a captive portal, a wrong URL) raises here and is retried.
            dropped = json.loads(body)["dropped"]
            if dropped:
                self._log.warn("aetheris: daily event limit reached, {n} events not stored", n=dropped)
        elif code in (http.BAD_REQUEST, http.REQUEST_ENTITY_TOO_LARGE):
            # Resending the same batch would fail forever and block everything behind it.
            self._log.error("aetheris: batch refused ({code}), {n} events lost", code=code, n=len(self.sending))
        else:
            self.retry("invalid sensor key" if code == http.UNAUTHORIZED else f"HTTP {code}")
            return
        self.sending = None
        self.failures = 0
        self.last_sent = time.time()
        if self.queue:
            reactor.callLater(0, self.tick)

    def retry(self, why):
        room = MAX_QUEUED - len(self.queue)
        self.queue.extendleft(reversed(self.sending[-room:] if room else []))
        self.sending = None
        self.failures += 1
        delay = min(300, 5 * 2 ** min(self.failures, 6))
        self.retry_at = time.time() + delay
        self._log.warn("aetheris: send failed ({why}), retrying in {delay}s", why=why, delay=delay)
