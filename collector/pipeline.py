"""Part 6: read every source, keep relevant recent adverts, write the site's data file."""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .clean import clean_html, to_text
from .lock import LockError, credentials, seal, unseal
from .logos import collect_logos
from .net import FetchError, fetch_bytes
from .places import countries_in
from .scoring import assess
from .sources import NEEDS_KEYS, READERS, make_options, parse_date

ROOT = Path(__file__).resolve().parent.parent
AGENCY = re.compile(r"recruit|staffing|randstad|\bhays\b|sthree|computer futures|michael page|robert (half|walters)|experis|manpower|"
                    r"adecco|harnham|hudson|talent|headhunt|personal(dienst|berat)|consult(ing)? partners|\bjobs?\b|akkodis|"
                    r"huxley|progressive|oxford knight|anson mccade|la fosse|nigel frank|tenth revolution|client server|understanding recruitment", re.I)
OPEN_FEEDS = {"arbeitnow", "reed", "adzuna"}


def read_json(path, fallback):
    try:
        return json.loads(Path(path).read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        return fallback


def write_json(path, value, **style):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, **style), "utf-8")
    temporary.replace(path)


def source_key(company):
    return f"{company['system']}:{company.get('id') or company.get('host') or company['name']}"


def web_link(value):
    """Only ordinary https links ever reach the site."""
    parts = urllib.parse.urlsplit(value or "")
    return value if parts.scheme == "https" and parts.netloc else ""


def build_job(raw, company, seen, now):
    """Turn one raw advert into a site record, or None when it is not a match."""
    name = (raw.get("company") or company["name"]).strip()
    if company["system"] in OPEN_FEEDS and AGENCY.search(name):
        return None
    places = [re.sub(r"\s+", " ", place).strip() for place in raw["places"] if place and place.strip()]
    codes = raw.get("countries")
    codes = [code for code in countries_in(*codes)] if codes is not None else countries_in(*places)
    link, html = web_link(raw["url"]), clean_html(raw.get("html"))
    text = to_text(html)
    result = assess(raw["title"], text)
    if not codes or not link or not result:
        return None

    key = hashlib.sha1(f"{source_key(company)}|{raw['ref']}".encode()).hexdigest()[:12]
    first_seen = seen.setdefault(key, now.isoformat(timespec="seconds"))
    posted = raw.get("posted")
    here = [place for place in places if countries_in(place)] or places
    return {
        "id": key, "ref": raw["ref"], "title": re.sub(r"\s+", " ", raw["title"]).strip(), "company": name,
        "location": "; ".join(dict.fromkeys(here))[:200], "countries": codes,
        "posted": min(posted, now).isoformat(timespec="seconds") if posted else None, "firstSeen": first_seen,
        "url": link, "apply": web_link(raw.get("apply")) or link, "salary": (raw.get("salary") or "")[:120],
        "workplace": (raw.get("workplace") or "").replace("OnSite", "On-site").replace("onsite", "On-site").replace("_", " ").capitalize()
                     if raw.get("workplace") not in (None, "unspecified") else "",
        "partial": bool(raw.get("partial")), "jd": html, "source": company["system"], "sourceKey": source_key(company), **result,
    }


def freshness(job):
    return job["posted"] or job["firstSeen"]


def remove_duplicates(jobs):
    """Same employer, title and country counts once. A company's own page beats a job feed."""
    best = {}
    for job in sorted(jobs, key=lambda j: (j["source"] in OPEN_FEEDS, j["partial"], -len(j["jd"]))):
        title = re.sub(r"\([^)]*\)|[^a-z0-9+#]+", " ", job["title"].lower()).split()
        company = re.sub(r"\b(ltd|limited|gmbh|plc|inc|se|ag|bv|group)\b|[^a-z0-9]", "", job["company"].lower())
        key = (company, " ".join(title), job["countries"][0])
        if key not in best:
            best[key] = job
        elif job["location"] not in best[key]["location"]:
            best[key]["location"] = f"{best[key]['location']}; {job['location']}"[:200]
    return list(best.values())


def run_source(company, options, seen, now):
    """Returns (jobs, health). Problems are recorded, never raised."""
    health = {"key": source_key(company), "name": company["name"], "system": company["system"], "ok": True, "jobs": 0}
    try:
        jobs = [job for raw in READERS[company["system"]](company, options) if (job := build_job(raw, company, seen, now))]
        health["jobs"] = len(jobs)
        return jobs, health
    except FetchError as error:
        health.update(ok=False, problem=str(error))
    except (KeyError, TypeError, ValueError, IndexError, AttributeError) as error:
        health.update(ok=False, problem=f"unexpected reply ({type(error).__name__})")
    return [], health


def earlier_data(path, email, code):
    """The last published adverts, from the live site or this folder. Used when a source is briefly down."""
    try:
        address = os.environ.get("PREVIOUS_DATA_URL")
        return unseal(fetch_bytes(address) if address else path.read_bytes(), email, code)
    except (FetchError, LockError, OSError):
        print("No earlier data could be opened, so this run starts fresh")
        return {}


def main(now=None):
    now = now or datetime.now(timezone.utc)
    try:
        email, code = credentials()  # checked first: nothing is ever published unlocked
    except LockError as error:
        print(f"Stopped: {error}")
        return 1
    settings = read_json(ROOT / "config/settings.json", {})
    companies = read_json(ROOT / "config/companies.json", [])
    if not settings or not companies:
        print("config/settings.json or config/companies.json is missing or not valid JSON")
        return 1
    companies = [c for c in companies if all(os.environ.get(k) for k in NEEDS_KEYS.get(c["system"], []))]
    seen, output = read_json(ROOT / "state/seen.json", {}), ROOT / "site/data/jobs.bin"
    previous = earlier_data(output, email, code)

    options = make_options(settings, now)
    with ThreadPoolExecutor(settings["parallel_sources"]) as pool:
        results = list(pool.map(lambda c: run_source(c, options, seen, now), companies))

    jobs, health = [], []
    for found, status in results:
        if not status["ok"]:  # keep yesterday's adverts when a site is briefly down
            kept = [job for job in previous.get("jobs", []) if job.get("sourceKey") == status["key"]]
            status["kept"], found = len(kept), kept
        jobs += found
        health.append(status)
        print(f"{'ok  ' if status['ok'] else 'FAIL'} {status['name']:<32} {len(found):>4}  {status.get('problem', '')}")

    if not any(status["ok"] for status in health):
        print("Every source failed, so the site was left as it was.")
        return 1

    jobs = remove_duplicates([job for job in jobs if parse_date(freshness(job)) >= options["cutoff"]])
    jobs.sort(key=lambda job: (freshness(job)[:10], job["score"]), reverse=True)
    jobs = jobs[:settings["max_jobs"]]

    keep_from = (now - timedelta(days=120)).isoformat()
    live = {job["id"] for job in jobs}
    write_json(ROOT / "state/seen.json", {k: v for k, v in sorted(seen.items()) if k in live or v >= keep_from}, indent=0)
    data = {"updated": now.isoformat(timespec="seconds"), "repository": os.environ.get("GITHUB_REPOSITORY", ""),
            "maxAgeDays": settings["max_age_days"], "logos": collect_logos(read_json(ROOT / "config/logos.json", {}), ROOT / "site/logos"),
            "sources": sorted(health, key=lambda s: s["name"].lower()), "jobs": jobs}
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".tmp")
    temporary.write_bytes(seal(data, email, code, data["repository"]))
    temporary.replace(output)
    working = sum(status["ok"] for status in health)
    print(f"\n{len(jobs)} jobs from {working} of {len(health)} sources")
    return 0


if __name__ == "__main__":
    sys.exit(main())
