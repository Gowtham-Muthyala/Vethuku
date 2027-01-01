"""Part 6: read every source, keep relevant recent adverts, write the site's data file."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .alerts import AlertError, send, switch_to, welcome, worth_sending, write_email
from .clean import clean_html, to_text
from .lock import LockError, credentials, seal, unseal
from .logos import advert_domains, collect_logos
from .net import BUSY, PACES, FetchError, fetch_bytes
from .places import NAMES, countries_in
from .opened import Opened
from .scoring import assess, rules
from .sources import NEEDS_KEYS, READERS, career_link, make_options, parse_date

ROOT = Path(__file__).resolve().parent.parent
AGENCY = re.compile(r"recruit|staffing|randstad|\bhays\b|sthree|computer futures|michael page|robert (half|walters)|experis|manpower|"
                    r"adecco|harnham|hudson|talent|headhunt|personal(dienst|berat)|consult(ing)? partners|\bjobs?\b|akkodis|"
                    r"huxley|progressive|oxford knight|anson mccade|la fosse|nigel frank|tenth revolution|client server|understanding recruitment", re.I)
OPEN_FEEDS = {"arbeitnow", "reed", "adzuna"}
KEY_PAGES = {"reed": "https://www.reed.co.uk/developers/jobseeker", "adzuna": "https://developer.adzuna.com/"}
SAME_TEXT = 0.9  # how much of two adverts must match before they count as one opening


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
    parts = [company["system"], company.get("id") or company.get("host") or company["name"], company.get("site")]
    return ":".join(part for part in parts if part)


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
        "listed": company["system"] in OPEN_FEEDS and not raw.get("employer_date"),  # the date is when the board listed it, not when it was posted
        "posted": min(posted, now).isoformat(timespec="seconds") if posted else None, "firstSeen": first_seen,
        "url": link, "apply": web_link(raw.get("apply")) or link, "salary": (raw.get("salary") or "")[:120],
        "workplace": (raw.get("workplace") or "").replace("OnSite", "On-site").replace("onsite", "On-site").replace("_", " ").capitalize()
                     if raw.get("workplace") not in (None, "unspecified") else "",
        "partial": bool(raw.get("partial")), "jd": html, "websites": advert_domains(raw.get("html")), "source": company["system"], "sourceKey": source_key(company), **result,
    }


def freshness(job):
    return job["posted"] or job["firstSeen"]


def phrases(job):
    """Every run of five words in the advert, leaving out its own place names. None when there is no text to compare."""
    places = set(re.findall(r"\w+", job["location"].lower()))
    words = [word for word in re.findall(r"\w+", to_text(job["jd"]).lower()) if word not in places]
    return {tuple(words[n:n + 5]) for n in range(max(1, len(words) - 4))} if words else None


def same_opening(kept, job):
    """Both already share employer, title and country. Real repeats measured 92% alike or more, separate openings 87% or less."""
    if job["source"] in OPEN_FEEDS and (kept["source"] not in OPEN_FEEDS or job["partial"]):
        return True
    one, two = phrases(kept), phrases(job)
    return bool(one and two) and len(one & two) / len(one | two) >= SAME_TEXT


def remove_duplicates(jobs):
    """Show each opening once. A company's own page beats a job feed, and openings that only share a title stay separate."""
    groups = {}
    for job in sorted(jobs, key=lambda j: (j["source"] in OPEN_FEEDS, j["partial"], j["firstSeen"], j["id"])):
        title = re.sub(r"\([^)]*\)|[^a-z0-9+#]+", " ", job["title"].lower()).split()
        company = re.sub(r"\b(ltd|limited|gmbh|plc|inc|se|ag|bv|group)\b|[^a-z0-9]", "", job["company"].lower())
        openings = groups.setdefault("|".join((company, " ".join(title), job["countries"][0])), [])
        kept = next((opening for opening in openings if same_opening(opening, job)), None)
        if kept is None:
            openings.append(job)
            continue
        kept.setdefault("copies", []).append({"id": job["id"], "ref": job["ref"]})
        if job["location"] not in kept["location"]:
            kept["location"] = f"{kept['location']}; {job['location']}"[:200]
    for key, openings in groups.items():
        if len(openings) > 1:
            for job in openings:
                job["group"] = key
    return [job for openings in groups.values() for job in openings]


def run_source(company, options, seen, now):
    """Returns (jobs, health). Problems are recorded, never raised."""
    health = {"key": source_key(company), "name": company["name"], "system": company["system"], "ok": True, "jobs": 0}
    try:
        jobs = [job for raw in READERS[company["system"]](company, options) if (job := build_job(raw, company, seen, now))]
        health["jobs"] = len(jobs)
        if note := options.get("notes", {}).get(company["system"]):
            health["why"] = note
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


def check_all(companies, settings, seen, now, employers=None):
    """Read every source in parallel. Returns [(jobs, health)] in the same order."""
    configured = {(c["system"], c.get("id")) for c in companies}
    options = {feed: {**make_options(settings, now, feed, employers, configured), "agency": AGENCY.search} for feed in (True, False)}
    with ThreadPoolExecutor(settings["parallel_sources"]) as pool:
        return list(pool.map(lambda c: run_source(c, options[c["system"] in OPEN_FEEDS], seen, now), companies))


FRESH = timedelta(hours=36)  # how long a Workday site counts as up to date
BREAKS = (180, 420)  # seconds to wait before asking the sites that were busy again


def check_workday(companies, settings, seen, now, opened):
    """Workday allows a limited number of requests at a time. Sites that were busy get another, slower try after a break."""
    options = {**make_options(settings, now), "opened": opened}
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda c: run_source(c, options, seen, now), companies))
    opened.save()
    for pause in BREAKS:
        busy = [n for n, (_, status) in enumerate(results) if BUSY in status.get("problem", "")]
        if not busy:
            break
        print(f"{len(busy)} sites were busy. Trying them again in {pause // 60} minutes.", flush=True)
        time.sleep(pause)
        PACES["myworkdayjobs.com"].start_over(3)
        for n in busy:
            results[n] = run_source(companies[n], options, seen, now)
        opened.save()
    return results


def known_employers(previous):
    """What earlier checks found, then employers that were on a job board last time, then the list in config."""
    names = [job["company"] for job in previous.get("jobs", []) if job.get("source") in OPEN_FEEDS] + read_json(ROOT / "config/employers.json", [])
    known = dict(previous.get("employers") or {})
    for name in names:
        if not AGENCY.search(name):
            known.setdefault(name, None)
    return known


def still_wanted(job, settings, now):
    days = settings["job_board_age_days" if job.get("listed", job["source"] in OPEN_FEEDS) else "company_age_days"]
    return parse_date(freshness(job)) >= now - timedelta(days=days)


def keep_earlier(results, previous):
    """When a site is briefly down, keep the adverts it had last time."""
    merged = []
    for found, status in results:
        if not status["ok"]:
            found = [job for job in previous.get("jobs", []) if job.get("sourceKey") == status["key"]]
            status["kept"] = len(found)
        merged.append((found, status))
        print(f"{'ok  ' if status['ok'] else 'FAIL'} {status['name']:<32} {len(found):>4}  {status.get('problem', '')}")
    return merged


def write_locked(path, value, email, code, site_name):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_bytes(seal(value, email, code, site_name))
    temporary.replace(path)


def from_mac(companies, path, email, code, seen, now):
    """Workday turns GitHub's shared servers away, so the Mac checks it and leaves a locked file here."""
    try:
        extra = unseal(path.read_bytes(), email, code)
    except OSError:
        extra, reason = None, "Waiting for the first check on your Mac"
    except LockError:
        extra, reason = None, "Your Mac uses a different email or code. Run mac/install.sh again"
    if extra is None:
        return [([], {"key": source_key(c), "name": c["name"], "system": c["system"], "ok": False, "jobs": 0, "problem": reason}) for c in companies]
    age = now - parse_date(extra["checked"])
    health, results = {status["key"]: status for status in extra["sources"]}, []
    for company in companies:
        key = source_key(company)
        status = dict(health.get(key) or {"key": key, "name": company["name"], "system": company["system"], "ok": False, "jobs": 0, "problem": "Not checked on your Mac yet"})
        jobs = [job for job in extra["jobs"] if job["sourceKey"] == key] if age < timedelta(days=7) else []
        for job in jobs:
            job["firstSeen"] = seen.setdefault(job["id"], now.isoformat(timespec="seconds"))  # when it reached the site
        if age > timedelta(days=2):
            status.update(ok=False, problem=f"Last checked on your Mac {age.days} days ago")
        print(f"{'mac ' if status['ok'] else 'WAIT'} {status['name']:<32} {len(jobs):>4}  {status.get('problem', '')}")
        results.append((jobs, status))
    return results


def sync_setup():
    """The access key for the private data repository. It is only ever written inside the encrypted file, never printed."""
    token, here = os.environ.get("SYNC_TOKEN", "").strip(), os.environ.get("GITHUB_REPOSITORY", "")
    if not token or "/" not in here:
        return None
    return {"token": token, "repo": os.environ.get("SYNC_REPO", "").strip() or f"{here.split('/')[0]}/vethuku-data"}


def email_matches(email, code):
    """Runs after the site is published. A failed email is tried again at the next check."""
    data = unseal((ROOT / "site/data/jobs.bin").read_bytes(), email, code)
    switch, sent = read_json(ROOT / "state/alerts.json", {}), read_json(ROOT / "state/alerts_sent.json", {})
    if not switch.get("on", True):
        print("Email alerts are paused.")
        return 0
    if not os.environ.get("ALERT_APP_PASSWORD"):
        print("To get email alerts, add the ALERT_APP_PASSWORD secret. The README explains how.")
        return 0
    if not switch and not sent:  # first run with the secret in place: jobs already on the site are not news
        welcome()
        write_json(ROOT / "state/alerts_sent.json", {"until": data["updated"]})
        print("Email alerts have started.")
        return 0
    jobs = worth_sending(data, read_json(ROOT / "state/seen.json", {}), switch, sent)
    if not jobs:
        print("Nothing to email.")
        return 0
    send(*write_email(jobs, os.environ.get("SITE_URL", "").replace("http://", "https://").rstrip("/") + "/"))
    write_json(ROOT / "state/alerts_sent.json", {"until": data["updated"]})
    print(f"Emailed {len(jobs)} new strong match{'es' if len(jobs) > 1 else ''}.")
    return 0


def main(now=None, arguments=()):
    parser = argparse.ArgumentParser(prog="collector", description="Collect recent jobs for the site")
    parser.add_argument("--for-site", action="store_true", help="check only Workday employers and write state/extra.bin (used by the Mac check)")
    parser.add_argument("--check-code", action="store_true", help="check that SITE_EMAIL and SITE_CODE open the published site")
    parser.add_argument("--email-matches", action="store_true", help="email new strong matches, when alerts are on")
    parser.add_argument("--alerts", choices=["on", "off"], help="pause email alerts (off) or start them again (on)")
    choice = parser.parse_args(list(arguments))
    now = now or datetime.now(timezone.utc)
    try:
        email, code = credentials()  # checked first: nothing is ever published unlocked
        if choice.check_code:
            unseal(fetch_bytes(os.environ["PREVIOUS_DATA_URL"]), email, code)
            print("The email and code open the site.")
            return 0
        if choice.alerts:
            write_json(ROOT / "state/alerts.json", switch_to(choice.alerts == "on", now))
            print(f"Email alerts are {choice.alerts}.")
            return 0
        if choice.email_matches:
            return email_matches(email, code)
    except (LockError, FetchError, AlertError) as error:
        print(f"Stopped: {error}")
        return 1
    settings = read_json(ROOT / "config/settings.json", {})
    companies = read_json(ROOT / "config/companies.json", [])
    if not settings or not companies:
        print("config/settings.json or config/companies.json is missing or not valid JSON")
        return 1
    links = {source_key(c): career_link(c) for c in companies}
    waiting = [{"name": c["name"], "url": KEY_PAGES[c["system"]]} for c in companies if not all(os.environ.get(k) for k in NEEDS_KEYS.get(c["system"], []))]
    companies = [c for c in companies if all(os.environ.get(k) for k in NEEDS_KEYS.get(c["system"], []))]
    seen, output, extra = read_json(ROOT / "state/seen.json", {}), ROOT / "site/data/jobs.bin", ROOT / "state/extra.bin"
    workday = [c for c in companies if c["system"] == "workday"]

    if choice.for_site:
        try:
            previous = unseal(extra.read_bytes(), email, code)
        except (OSError, LockError):
            previous = {}
        last_read = {status["key"]: status.get("read") or (previous["checked"] if status["ok"] else "") for status in previous.get("sources", [])}
        workday.sort(key=lambda company: last_read.get(source_key(company), ""))  # Workday may stop us part way, so whoever has waited longest goes first
        results = keep_earlier(check_workday(workday, settings, seen, now, Opened(ROOT / ".cache/workday.json", now)), previous)
        for _, status in results:
            status["read"] = now.isoformat(timespec="seconds") if status["ok"] else last_read.get(status["key"], "")
            was = parse_date(status["read"])
            if not status["ok"] and BUSY in status["problem"] and was and now - was < FRESH:  # its turn comes at the next check
                status.update(ok=True, jobs=status["kept"], why=f"Last read {was.day} {was:%B}, {was:%H:%M} UTC")
                del status["problem"]
        if not any(status["read"] == now.isoformat(timespec="seconds") for _, status in results):
            print("No Workday site answered, so nothing was changed.")
            return 1
        jobs = [job for found, _ in results for job in found if still_wanted(job, settings, now)]
        write_locked(extra, {"checked": now.isoformat(timespec="seconds"), "sources": [status for _, status in results], "jobs": jobs}, email, code, "mac")
        print(f"\n{len(jobs)} jobs from {sum(status['ok'] for _, status in results)} of {len(results)} Workday employers")
        return 0

    on_github = os.environ.get("GITHUB_ACTIONS") == "true"
    direct = [c for c in companies if not (on_github and c["system"] == "workday")]
    previous = earlier_data(output, email, code)
    employers = known_employers(previous)
    results = keep_earlier(check_all(direct, settings, seen, now, employers), previous)
    if not any(status["ok"] for _, status in results):
        print("Every source failed, so the site was left as it was.")
        return 1
    if on_github:
        results += from_mac(workday, extra, email, code, seen, now)

    jobs, health = [job for found, _ in results for job in found], [status for _, status in results]
    jobs = remove_duplicates([job for job in jobs if still_wanted(job, settings, now)])
    newest = lambda job: (freshness(job)[:10], job["score"])
    jobs = sorted(jobs, key=lambda job: (job["fit"] != "stretch", *newest(job)), reverse=True)[:settings["max_jobs"]]  # over the limit, weak and old ones go first
    jobs.sort(key=newest, reverse=True)
    for status in health:
        status["url"] = links.get(status["key"], "")

    keep_from = (now - timedelta(days=240)).isoformat()
    live = {job["id"] for job in jobs}
    write_json(ROOT / "state/seen.json", {k: v for k, v in sorted(seen.items()) if k in live or v >= keep_from}, indent=0)
    websites = {}
    for job in jobs:
        websites.setdefault(job["company"], []).extend(job.get("websites") or [])
    logos = collect_logos(read_json(ROOT / "config/logos.json", {}), ROOT / "site/logos", websites, ROOT / ".cache/websites.json")
    shown = [{k: v for k, v in job.items() if k != "websites"} for job in jobs]
    data = {"updated": now.isoformat(timespec="seconds"), "repository": os.environ.get("GITHUB_REPOSITORY", ""), "logos": logos,
            "sources": sorted(health, key=lambda s: s["name"].lower()), "byHand": read_json(ROOT / "config/by_hand.json", []), "platforms": read_json(ROOT / "config/platforms.json", []), "waiting": waiting, "employers": {name: entry for name, entry in employers.items() if not AGENCY.search(name)}, "alerts": "paused" if not read_json(ROOT / "state/alerts.json", {}).get("on", True) else "on" if os.environ.get("ALERTS_READY") == "true" else "needs secret", "countries": NAMES, "jobs": shown, "rules": rules(), "sync": sync_setup()}
    write_locked(output, data, email, code, data["repository"])
    print(f"\n{len(jobs)} jobs from {sum(status['ok'] for status in health)} of {len(health)} sources")
    return 0


if __name__ == "__main__":
    sys.exit(main(arguments=sys.argv[1:]))
