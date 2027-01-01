"""Part 7: download company logos, so the site never calls another server for them.

A company's website comes from config/logos.json. For a new company it is worked out from links in
its own advert, or from its name when that website's title carries the same name.
"""
from __future__ import annotations

import html
import json
import re
import struct
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .net import USER_AGENT, trusted

SERVICE = "https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=https://{}"
SMALLEST = 24  # the service answers with a 16-pixel globe when it knows no logo
RETRY_AFTER = 14 * 86400  # look again for a missing logo after two weeks
NOT_EMPLOYERS = re.compile(r"(^|\.)(lever|greenhouse|ashbyhq|workable|smartrecruiters|myworkdayjobs|personio|recruitee|teamtailor|join|arbeitnow|linkedin|"
                           r"google|youtube|facebook|instagram|twitter|x|github|glassdoor|kununu|medium|notion|bit|goo|gmail|outlook|indeed|xing|tiktok|w3)\.[a-z.]+$")


def name_key(name):
    name = re.sub(r"\([^)]*\)", " ", name.lower())
    name = re.sub(r"\b(gmbh|ag|se|ltd|limited|plc|inc|sas|bv|kg|co|group|holding|germany|deutschland|netherlands|europe)\b", " ", name)
    return re.sub(r"[^a-z0-9]", "", name)


def advert_domains(raw_html):
    """Websites and email domains mentioned in an advert, without job systems and social networks."""
    found = re.findall(r"(?:https?://|@)([a-z0-9.-]+\.[a-z]{2,})", html.unescape(raw_html or "").lower())
    return [d for d in dict.fromkeys(re.sub(r"^www\.", "", domain).strip(".") for domain in found) if not NOT_EMPLOYERS.search(d)]


def _own_domain(name, domains):
    key = name_key(name)
    for domain in domains:
        labels = domain.split(".")
        brand = labels[-3] if len(labels) > 2 and labels[-2] in ("co", "com", "org") else labels[-2]
        brand = brand.replace("-", "")
        if len(brand) >= 3 and key and (brand == key or (len(brand) >= 4 and (key.startswith(brand) or brand.startswith(key)) and len(key) >= 3)):
            return ".".join(labels[-3:] if len(labels) > 2 and labels[-2] in ("co", "com", "org") else labels[-2:])
    return None


def _get(url, limit=300_000, timeout=8):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout, context=trusted()) as response:
        return response.read(limit), response.geturl()


_PROBLEMS = (urllib.error.URLError, TimeoutError, ConnectionError, ValueError, OSError)


def _guess(name):
    """Try the plain company name as a website, and accept it only if the page title names the company."""
    key = name_key(name)
    if not 5 <= len(key) <= 30:
        return None
    for ending in ("com", "de", "ai", "io"):
        try:
            page, address = _get(f"https://{key}.{ending}", 100_000)
        except _PROBLEMS:
            continue
        title = re.search(rb"<title[^>]*>(.*?)</title>", page, re.I | re.S)
        host = urllib.parse.urlsplit(address).netloc
        if title and key in name_key(title.group(1).decode("utf-8", "replace")) and key[:5] in host.replace("-", ""):
            return f"{key}.{ending}"
    return None


def image_type(data):
    """File ending for a usable image, or None. Checks the content, not the server's label."""
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) > 24:
        return ".png" if min(struct.unpack(">II", data[16:24])) >= SMALLEST else None
    if data[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def _home_page_icon(domain):
    """The larger icon a website offers for phones."""
    page, address = _get(f"https://{domain}", 200_000)
    for tag in re.findall(r"<link\b[^>]*>", page.decode("utf-8", "replace"), re.I):
        if re.search(r"rel=[\"']?[^\"'>]*apple-touch-icon", tag, re.I):
            link = re.search(r"href=[\"']?([^\"' >]+)", tag, re.I)
            target = urllib.parse.urljoin(address, html.unescape(link.group(1))) if link else ""
            if target.startswith("https://"):
                return _get(target)[0]
    return b""


def _download(domain, folder):
    slug = re.sub(r"[^a-z0-9]+", "-", domain.lower()).strip("-")
    for ending in (".png", ".jpg", ".webp"):
        if (folder / (slug + ending)).exists():
            return slug + ending
    for source in (lambda: _get(SERVICE.format(domain))[0], lambda: _home_page_icon(domain)):
        try:
            data = source()
        except _PROBLEMS:
            continue
        if ending := image_type(data):
            (folder / (slug + ending)).write_bytes(data)
            return slug + ending
    return None


def collect_logos(websites, folder, companies=None, memory_file=None):
    """Map company names to files in site/logos. `companies` is {name: [domains seen in its adverts]}."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    try:
        memory = json.loads(Path(memory_file).read_text("utf-8"))
    except (TypeError, OSError, ValueError):
        memory = {}
    known, now = {name_key(name) for name in websites}, time.time()

    def find_site(item):
        name, domains = item
        past = memory.get(name)
        if past and (past["site"] or now - past["at"] < RETRY_AFTER):
            return name, past["site"], past["at"]
        return name, _own_domain(name, domains) or _guess(name), now

    with ThreadPoolExecutor(12) as pool:
        for name, site, at in pool.map(find_site, [(n, d) for n, d in (companies or {}).items() if name_key(n) not in known]):
            memory[name] = {"site": site, "at": at}
            if site:
                websites = {**websites, name: site}
        domains = sorted(set(websites.values()))
        files = dict(zip(domains, pool.map(lambda domain: _download(domain, folder), domains)))
    if memory_file:
        Path(memory_file).parent.mkdir(parents=True, exist_ok=True)
        Path(memory_file).write_text(json.dumps(memory, ensure_ascii=False), "utf-8")
    found = {name: files[domain] for name, domain in websites.items() if files[domain]}
    have = {name_key(name) for name in found}
    missing = sorted(name for name in companies or {} if name_key(name) not in have)
    print(f"Logos: {len(companies or {}) - len(missing)} of {len(companies or {})} companies with jobs" + (f". Initials for: {', '.join(missing)}" if missing else ""))
    return found
