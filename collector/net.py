"""Part 1: small HTTP helper with retries. Standard library only."""
from __future__ import annotations

import base64
import functools
import json
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

USER_AGENT = "Mozilla/5.0 (compatible; job-finder/1.0; personal job search)"
WAIT_AFTER_429 = 20  # seconds, when the service gives no Retry-After
RETRY_CODES = {408, 425, 429, 500, 502, 503, 504}


class _Pace:
    """Spaces out requests to services that share one rate limit across many employers."""

    def __init__(self, seconds, patience=3):
        self.seconds, self.patience = seconds, patience
        self.lock, self.next_time, self.held_at, self.refusals = threading.Lock(), 0.0, 0.0, 0

    def wait(self):
        """Take the next free slot. Requests already queued also respect a later request to slow down."""
        while True:
            with self.lock:
                now = time.monotonic()
                if now >= self.next_time or self.given_up:
                    self.next_time = max(self.next_time, now + self.seconds)
                    return now
                pause = self.next_time - now
            time.sleep(pause)

    def refused(self, started, seconds):
        """Hold every request to this service. Refusals of one burst count once."""
        with self.lock:
            if started >= self.held_at:
                self.refusals += 1
                self.held_at = time.monotonic()
            self.next_time = max(self.next_time, time.monotonic() + seconds)

    def start_over(self, seconds):
        """A fresh, slower round after a break."""
        with self.lock:
            self.seconds, self.refusals = seconds, 0

    @property
    def given_up(self):
        return self.refusals >= self.patience


PACES = {"myworkdayjobs.com": _Pace(1.5, patience=6)}
BUSY = "asked us to slow down, so it will be tried again at the next check"


class FetchError(RuntimeError):
    """A source could not be read after every retry."""


@functools.lru_cache(maxsize=1)
def trusted():
    """Certificate checks stay on. Python on a Mac often has no certificates of its own, so use the Mac's, or certifi's."""
    if sys.platform != "darwin":
        return ssl.create_default_context()
    try:
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:  # Python 3.9
        import certifi
        return ssl.create_default_context(cafile=certifi.where())


def fetch_bytes(url, timeout=40):
    """GET a small binary file, such as the site's own locked data."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=timeout, context=trusted()) as response:
            return response.read(50_000_000)
    except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
        raise FetchError(str(getattr(error, "code", "") or getattr(error, "reason", error))) from None


def fetch_json(url, *, body=None, params=None, basic_auth=None, timeout=40, attempts=3):
    """GET (or POST when body is given) and decode JSON."""
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json", "Accept-Language": "en"}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if basic_auth:
        headers["Authorization"] = "Basic " + base64.b64encode(basic_auth.encode()).decode()

    host = urllib.parse.urlsplit(url).netloc  # never log the query: it can hold API keys
    pace = next((pace for name, pace in PACES.items() if host.endswith(name)), None)
    reason = "unknown error"
    for attempt in range(attempts):
        if pace:
            if pace.given_up:
                raise FetchError(f"{host}: {BUSY}")
            started = pace.wait()
        try:
            request = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(request, timeout=timeout, context=trusted()) as response:
                reply = json.loads(response.read().decode("utf-8", "replace"))
            if pace:
                pace.refusals = 0
            return reply
        except urllib.error.HTTPError as error:
            reason = BUSY if error.code == 429 else f"HTTP {error.code}"
            if error.code not in RETRY_CODES:
                break
            if pace and error.code == 429:
                asked = (error.headers.get("Retry-After") or "") if error.headers else ""
                pace.refused(started, min(90, int(asked)) if asked.isdigit() else WAIT_AFTER_429 * (attempt + 1))
                continue
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            reason = str(getattr(error, "reason", error)) or type(error).__name__
        except json.JSONDecodeError:
            reason = "reply was not JSON"
            break
        if attempt + 1 < attempts:
            time.sleep(1.5 * 2**attempt)
    raise FetchError(f"{host}: {reason}")
