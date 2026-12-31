"""Part 1: small HTTP helper with retries. Standard library only."""
from __future__ import annotations

import base64
import json
import time
import urllib.error
import urllib.parse
import urllib.request

USER_AGENT = "Mozilla/5.0 (compatible; job-finder/1.0; personal job search)"
RETRY_CODES = {408, 425, 429, 500, 502, 503, 504}


class FetchError(RuntimeError):
    """A source could not be read after every retry."""


def fetch_bytes(url, timeout=40):
    """GET a small binary file, such as the site's own locked data."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=timeout) as response:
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
    reason = "unknown error"
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as error:
            reason = f"HTTP {error.code}"
            if error.code not in RETRY_CODES:
                break
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            reason = str(getattr(error, "reason", error)) or type(error).__name__
        except json.JSONDecodeError:
            reason = "reply was not JSON"
            break
        if attempt + 1 < attempts:
            time.sleep(1.5 * 2**attempt)
    raise FetchError(f"{host}: {reason}")
