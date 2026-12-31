"""Part 7: download company logos once, so the site never calls another server for them."""
from __future__ import annotations

import re
import struct
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .net import USER_AGENT

SERVICE = ("https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://{}")
SMALLEST = 24  # the service answers with a 16-pixel globe when it knows no logo


def image_type(data):
    """File ending for a usable image, or None. Checks the content, not the server's label."""
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) > 24:
        return ".png" if min(struct.unpack(">II", data[16:24])) >= SMALLEST else None
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def _download(domain, folder):
    slug = re.sub(r"[^a-z0-9]+", "-", domain.lower()).strip("-")
    for ending in (".png", ".jpg", ".webp"):
        if (folder / (slug + ending)).exists():
            return slug + ending
    try:
        request = urllib.request.Request(SERVICE.format(domain), headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(request, timeout=15) as response:
            data = response.read(300_000)
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        return None
    ending = image_type(data)
    if not ending:
        return None
    (folder / (slug + ending)).write_bytes(data)
    return slug + ending


def collect_logos(websites, folder):
    """Map company names to files in site/logos. A missing logo is fine: the site shows initials."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    domains = sorted(set(websites.values()))
    with ThreadPoolExecutor(12) as pool:
        files = dict(zip(domains, pool.map(lambda domain: _download(domain, folder), domains)))
    found = {name: files[domain] for name, domain in websites.items() if files[domain]}
    print(f"Logos: {len(found)} of {len(websites)} companies")
    return found
