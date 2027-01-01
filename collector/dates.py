"""Part 9: real posting dates for job board adverts.

A board like Arbeitnow gives the time it copied an advert, which can be weeks after the employer posted it.
Many of those employers publish the real date in their own public Personio, Greenhouse or Ashby feed, so look there."""
from __future__ import annotations

import re
import urllib.robotparser
import xml.etree.ElementTree as ElementTree
from concurrent.futures import ThreadPoolExecutor

from .net import FetchError, fetch_bytes, fetch_json
from .places import countries_in

LEGAL = re.compile(r"[-\s.](gmbh|ag|se|ltd|limited|b\.?v\.?|n\.?v\.?|inc|group|kg|co|plc)(?=[-\s.]|$)", re.I)


def same_title(title):
    """Ignores gender notes such as (m/w/d), but keeps (Backend) or (Risk), which can be a different job."""
    title = re.sub(r"\((?:[a-z*]{1,3}\s*[/|,]\s*)+[a-z*]{1,6}\)|\(all genders\)|\(\*?gn\*?\)", " ", title.lower())
    return " ".join(re.sub(r"[^\w+#]+", " ", title).split())


def feed_names(company):
    """Likely feed addresses. "LiveEO GmbH" is usually "liveeo" in a feed address, and "Agile Robots" is "agilerobots" or "agile-robots"."""
    short, full = (re.findall(r"[a-z0-9]+", text) for text in (LEGAL.sub(" ", " " + company.lower()), company.lower()))
    return list(dict.fromkeys(name for name in ("".join(short), "-".join(short), "-".join(full)) if 3 <= len(name) <= 40))


def may_read(site, *addresses):
    """Which of these pages the site's robots.txt allows."""
    rules = urllib.robotparser.RobotFileParser()
    try:
        rules.parse(fetch_bytes(f"{site}/robots.txt", timeout=15).decode("utf-8", "replace").splitlines())
    except FetchError as error:
        if str(error) != "404":
            raise
        rules.parse([])
    return [address for address in addresses if rules.can_fetch("job-finder", address)]


def teamtailor(name):
    """Jobs from the RSS feed Teamtailor publishes for a career page. It is common in the Nordic countries."""
    site, jobs = f"https://{name}.teamtailor.com", []
    plain = lambda tag: tag.rsplit("}", 1)[-1].lower()
    for address in may_read(site, f"{site}/jobs.rss"):
        for item in ElementTree.fromstring(fetch_bytes(address, timeout=15)).iter("item"):
            places = [", ".join(dict.fromkeys(part.text.strip() for part in spot if plain(part.tag) in ("city", "country") and (part.text or "").strip())) for spot in item.iter() if plain(spot.tag) == "location"]
            jobs.append({"title": item.findtext("title") or "", "places": [place for place in places if place], "posted": item.findtext("pubDate"), "link": item.findtext("link") or "", "html": item.findtext("description") or ""})
    return jobs


def personio_feed(name, languages=("",)):
    """The feed Personio publishes for an employer's own career page, once for each language. Empty when the employer keeps robots out."""
    site = f"https://{name}.jobs.personio.de"
    addresses = [f"{site}/xml" + (f"?language={language}" if language else "") for language in languages]
    return [ElementTree.fromstring(fetch_bytes(address, timeout=15)) for address in may_read(site, *addresses)]  # some employers ask automated readers to stay out


def personio(name):
    site = f"https://{name}.jobs.personio.de"
    return [{"title": job.findtext("name") or "", "places": [office.text or "" for office in job.iter("office")], "posted": job.findtext("createdAt"),
             "link": f"{site}/job/{job.findtext('id')}"} for root in personio_feed(name) for job in root.iter("position")]


def greenhouse(name):
    rows = fetch_json(f"https://boards-api.greenhouse.io/v1/boards/{name}/jobs", timeout=15, attempts=1)["jobs"]
    return [{"title": job["title"], "places": [(job.get("location") or {}).get("name") or ""], "posted": job.get("first_published"), "link": job["absolute_url"]} for job in rows]


def ashby(name):
    rows = fetch_json(f"https://api.ashbyhq.com/posting-api/job-board/{name}", timeout=15, attempts=1)["jobs"]
    return [{"title": job["title"], "places": [job.get("location") or ""], "posted": job.get("publishedAt"), "link": job["jobUrl"]} for job in rows]


def employer_feed(company):
    """Every open job in the employer's own feed, or an empty list when there isn't one to read."""
    for read in (personio, greenhouse, ashby):
        for name in feed_names(company):
            try:
                if jobs := read(name):
                    return jobs
            except (FetchError, ElementTree.ParseError, KeyError, TypeError, ValueError):
                continue
    return []


def find(advert, feed):
    """The employer's own copy of this advert. Nothing is guessed when two of them could be it."""
    matches = [job for job in feed if job["posted"] and same_title(job["title"]) == same_title(advert["title"])]
    words = lambda places: {word for word in re.findall(r"\w{4,}", " ".join(places).lower())}
    here = [job for job in matches if words(job["places"]) & words(advert["places"])] or \
           [job for job in matches if set(countries_in(*job["places"])) & set(countries_in(*advert["places"]))]
    days = {job["posted"][:10] for job in here}
    return here[0] if len(days) == 1 else None


def add_real_dates(adverts, parse_date):
    """Changes the adverts in place: the real date and the employer's own link, where they can be found."""
    companies = list({advert["company"] for advert in adverts})
    with ThreadPoolExecutor(6) as pool:
        feeds = dict(zip(companies, pool.map(employer_feed, companies)))
    for advert in adverts:
        own = find(advert, feeds[advert["company"]])
        posted = parse_date(own["posted"]) if own else None
        if posted and (not advert["posted"] or posted <= advert["posted"]):
            advert.update(posted=posted, apply=own["link"], employer_date=True)
    return adverts
