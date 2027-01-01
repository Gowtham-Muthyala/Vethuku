"""Part 5: one reader per career system. Each yields adverts in a common shape.

A reader takes (company, options) and yields dicts with:
  ref, title, company, places (list), countries (optional list of ISO codes),
  posted (aware datetime or None), html, url, apply, salary, workplace, partial
"""
from __future__ import annotations

import os
import re
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from .dates import add_real_dates, personio_feed, teamtailor as teamtailor_feed
from .finder import read_employers
from .net import FetchError, fetch_bytes, fetch_json
from .pages import job_body, job_rows
from .places import countries_in, is_vague
from .scoring import PYTHON, title_matches, worth_reading

UTC = timezone.utc


def parse_date(value):
    """ISO text, epoch seconds or epoch milliseconds to an aware datetime."""
    if value in (None, ""):
        return None
    try:
        if isinstance(value, (int, float)):
            return datetime.fromtimestamp(value / 1000 if value > 1e11 else value, UTC)
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
    except (ValueError, OverflowError, OSError):
        return None


def recent(posted, options):
    return posted is None or posted >= options["cutoff"]


def details(items, load, workers=6):
    """Download full adverts in parallel. One broken advert never stops the rest."""
    def safe(item):
        try:
            return load(item)
        except (FetchError, KeyError, TypeError, IndexError) as error:
            failures.append(error)
            return None
    items, failures = list(items), []
    with ThreadPoolExecutor(workers) as pool:
        results = list(pool.map(safe, items))
    if failures and len(failures) == len(items):
        raise FetchError("found adverts but could not open any of them")
    return [job for job in results if job]


# ---- 5a. Greenhouse -------------------------------------------------------
def greenhouse(company, options):
    data = fetch_json(f"https://boards-api.greenhouse.io/v1/boards/{company['id']}/jobs?content=true", timeout=90)
    for job in data["jobs"]:
        places = [(job.get("location") or {}).get("name") or ""]
        posted = parse_date(job.get("first_published") or job.get("updated_at"))
        if worth_reading(job["title"]) and countries_in(*places) and recent(posted, options):
            yield {"ref": str(job["id"]), "title": job["title"], "places": places, "posted": posted,
                   "html": job.get("content"), "url": job["absolute_url"], "apply": job["absolute_url"]}


# ---- 5b. Lever ------------------------------------------------------------
def lever(company, options):
    for job in fetch_json(f"https://{company.get('host') or 'api.lever.co'}/v0/postings/{company['id']}?mode=json", timeout=90):
        groups = job.get("categories") or {}
        places = groups.get("allLocations") or [groups.get("location") or ""]
        posted = parse_date(job.get("createdAt"))
        if not (worth_reading(job["text"]) and countries_in(*places) and recent(posted, options)):
            continue
        body = (job.get("description") or "") + "".join(
            f"<h4>{part.get('text', '')}</h4><ul>{part.get('content', '')}</ul>" for part in job.get("lists") or []
        ) + (job.get("additional") or "")
        yield {"ref": job["id"], "title": job["text"], "places": places, "posted": posted, "html": body,
               "url": job["hostedUrl"], "apply": job.get("applyUrl") or job["hostedUrl"],
               "salary": _lever_salary(job.get("salaryRange")), "workplace": job.get("workplaceType")}


def _lever_salary(pay):
    if not pay or not pay.get("min"):
        return ""
    return f"{pay.get('currency', '')} {pay['min']:,.0f}–{pay.get('max') or pay['min']:,.0f}".strip()


# ---- 5c. Ashby ------------------------------------------------------------
def ashby(company, options):
    url = f"https://api.ashbyhq.com/posting-api/job-board/{company['id']}?includeCompensation=true"
    for job in fetch_json(url, timeout=90)["jobs"]:
        address = ((job.get("address") or {}).get("postalAddress") or {})
        main = ", ".join(x for x in (job.get("location"), address.get("addressCountry")) if x)
        places = [main] + [x.get("location") or "" for x in job.get("secondaryLocations") or []]
        posted = parse_date(job.get("publishedAt"))
        if job.get("isListed") is False or not (
                worth_reading(job["title"]) and countries_in(*places) and recent(posted, options)):
            continue
        yield {"ref": job["id"], "title": job["title"], "places": places, "posted": posted,
               "html": job.get("descriptionHtml") or job.get("descriptionPlain"), "url": job["jobUrl"],
               "apply": job.get("applyUrl") or job["jobUrl"], "workplace": job.get("workplaceType"),
               "salary": (job.get("compensation") or {}).get("compensationTierSummary") or ""}


# ---- 5d. Workday ----------------------------------------------------------
def workday(company, options):
    host, tenant, site = company["host"], company["host"].split(".")[0], company["site"]
    base = f"https://{host}/wday/cxs/{tenant}/{site}"
    found, offset, total = {}, 0, 1
    while offset < min(total, options["workday_limit"]):
        page = fetch_json(f"{base}/jobs", body={"appliedFacets": {}, "limit": 20, "offset": offset,
                                                "searchText": company.get("search", "python")})
        rows = page.get("jobPostings") or []
        total = page.get("total") or total  # later pages can report 0
        if not rows:
            break
        for row in rows:
            path, place = row.get("externalPath"), row.get("locationsText") or ""
            if not path or not worth_reading(row.get("title") or "") or not _posted_recently(row.get("postedOn"), options):
                continue
            # Office names such as "Glasgow Campus" match directly; "3 Locations" needs the full advert.
            if countries_in(place) or is_vague(place) or countries_in(path.split("/")[2].replace("-", " ")):
                found[path] = row
        offset += 20

    opened = options.get("opened")  # adverts this Mac already has, so each one is downloaded once and not at every check

    # Likely titles first. The others are opened a few at a time, so Workday isn't flooded, and the rest follow at later checks.
    spare, chosen = options.get("workday_extra", 60), []
    for path, row in sorted(found.items(), key=lambda item: not title_matches(item[1].get("title") or "")):
        if not title_matches(row.get("title") or "") and not (opened and opened.get(base + path)):
            if spare <= 0:
                continue
            spare -= 1
        chosen.append(path)

    def load(path):
        info = (opened.get(base + path) if opened else None) or fetch_json(base + path)["jobPostingInfo"]
        if opened is not None:
            opened.keep(base + path, info)
        if not recent(parse_date(info.get("startDate")), options):
            return None
        places = [info.get("location") or ""] + (info.get("additionalLocations") or [])
        country = (((info.get("jobRequisitionLocation") or {}).get("country") or {}).get("alpha2Code") or "")
        codes = set(countries_in(*places, (info.get("country") or {}).get("descriptor") or "", country))
        url = info.get("externalUrl") or f"https://{host}/{site}{path}"
        return {"ref": info.get("jobReqId") or path, "title": info["title"], "places": places, "countries": sorted(codes),
                "posted": parse_date(info.get("startDate")), "html": info.get("jobDescription"),
                "url": url, "apply": url, "workplace": info.get("remoteType")}

    yield from details(chosen, load)


def _posted_recently(label, options):
    """Workday lists say 'Posted Today', 'Posted 8 Days Ago' or 'Posted 30+ Days Ago'."""
    match = re.search(r"(\d+)(\+?) Days", label or "", re.I)
    if not match:
        return True
    if match.group(2):  # "30+" hides the real date, which the full advert gives
        return options["max_age_days"] > 30
    return int(match.group(1)) <= options["max_age_days"]


# ---- 5e. Oracle Recruiting (JPMorganChase) ---------------------------------
def oracle(company, options):
    api = f"https://{company['host']}/hcmRestApi/resources/latest"
    site, offset, found = company["site"], 0, {}
    while offset < 1000:
        finder = f"findReqs;siteNumber={site},keyword=python,limit=100,offset={offset},sortBy=POSTING_DATES_DESC"
        page = fetch_json(f"{api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations"
                          f"&finder={urllib.parse.quote(finder, safe=';=,')}")
        rows = page["items"][0].get("requisitionList") or []
        for row in rows:
            others = row.get("secondaryLocations") or []
            places = [row.get("PrimaryLocation") or ""] + [x.get("Name") or "" for x in others]
            codes = countries_in(row.get("PrimaryLocationCountry") or "", *(x.get("CountryCode") or "" for x in others))
            if codes and worth_reading(row["Title"]) and recent(parse_date(row.get("PostedDate")), options):
                found[row["Id"]] = (row, places, codes)
        oldest = parse_date(rows[-1].get("PostedDate")) if rows else None
        if len(rows) < 100 or (oldest and oldest < options["cutoff"]):
            break
        offset += 100

    def load(key):
        row, places, codes = found[key]
        finder = f'ById;Id="{key}",siteNumber={site}'
        item = fetch_json(f"{api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true"
                          f"&finder={urllib.parse.quote(finder, safe=';=,')}")["items"][0]
        body = "".join(item.get(field) or "" for field in (
            "ExternalDescriptionStr", "ExternalResponsibilitiesStr", "ExternalQualificationsStr"))
        url = f"https://{company['host']}/hcmUI/CandidateExperience/en/sites/{site}/job/{key}"
        return {"ref": str(key), "title": item.get("Title") or row["Title"], "places": places, "countries": codes,
                "posted": parse_date(item.get("ExternalPostedStartDate") or row.get("PostedDate")),
                "html": body, "url": url, "apply": url, "workplace": row.get("WorkplaceType")}

    yield from details(found, load)


# ---- 5f. SmartRecruiters --------------------------------------------------
def smartrecruiters(company, options):
    base, offset, found = f"https://api.smartrecruiters.com/v1/companies/{company['id']}/postings", 0, {}
    while offset < 1000:
        page = fetch_json(base, params={"q": "python", "limit": 100, "offset": offset})
        rows = page.get("content") or []
        for row in rows:
            place = row.get("location") or {}
            if (worth_reading(row["name"]) and countries_in((place.get("country") or "").upper())
                    and recent(parse_date(row.get("releasedDate")), options)):
                found[row["id"]] = row
        offset += 100
        if offset >= (page.get("totalFound") or 0) or not rows:
            break

    def load(key):
        row, item = found[key], fetch_json(f"{base}/{key}")
        sections = (item.get("jobAd") or {}).get("sections") or {}
        body = "".join(f"<h4>{part.get('title') or ''}</h4>{part.get('text') or ''}" for part in (
            sections.get(name) or {} for name in ("jobDescription", "qualifications", "additionalInformation", "companyDescription")))
        place = row["location"]
        url = (item.get("postingUrl") or f"https://jobs.smartrecruiters.com/{company['id']}/{key}").split("?")[0]
        return {"ref": str(key), "title": row["name"], "posted": parse_date(row.get("releasedDate")), "html": body, "url": url, "apply": url,
                "places": [place.get("fullLocation") or place.get("city") or ""], "countries": [place["country"].upper()],
                "workplace": "Remote" if place.get("remote") else "Hybrid" if place.get("hybrid") else ""}

    yield from details(found, load)


# ---- 5f-2. Workable --------------------------------------------------------
def workable(company, options):
    for job in fetch_json(f"https://apply.workable.com/api/v1/widget/accounts/{company['id']}?details=true", timeout=90)["jobs"]:
        spots = job.get("locations") or [{"city": job.get("city"), "country": job.get("country")}]
        places = [", ".join(x for x in (spot.get("city"), spot.get("country")) if x) for spot in spots]
        posted = parse_date(job.get("published_on") or job.get("created_at"))
        if worth_reading(job["title"]) and countries_in(*places) and recent(posted, options):
            yield {"ref": job["shortcode"], "title": job["title"], "places": places, "posted": posted, "html": job.get("description"),
                   "url": job["url"], "apply": job["url"], "workplace": "Remote" if job.get("telecommuting") else ""}


# ---- 5f-3. SuccessFactors career pages (Nomura) ------------------------------
def successfactors(company, options):
    """These sites have no feed, so this reads the public list pages and then each advert's own page."""
    found = {}
    for address in company["pages"]:
        for start in range(0, 500, 25):
            page = fetch_bytes(f"{address.rstrip('/')}/{f'{start}/' if start else ''}").decode("utf-8", "replace")
            rows = {urllib.parse.urljoin(address, link): (title, place) for link, title, place in job_rows(page)}
            if not rows and not start:
                raise FetchError("its job list could not be read, so the page may have changed")
            fresh = {url: row for url, row in rows.items() if url not in found}
            found.update(fresh)
            if not fresh or len(rows) < 25:
                break
    wanted = {url: row for url, row in found.items() if worth_reading(row[0]) and countries_in(row[1])}

    def load(url):
        title, place = wanted[url]
        body, posted = job_body(fetch_bytes(url).decode("utf-8", "replace"))
        if not body:
            raise FetchError("the advert could not be read")
        posted = parse_date(posted)
        if not recent(posted, options):
            return None
        return {"ref": url.rstrip("/").rsplit("/", 1)[-1], "title": title, "places": [place], "posted": posted, "html": body, "url": url, "apply": url}

    yield from details(wanted, load, workers=2)


# ---- 5f-4. Personio (many German employers) -----------------------------------
def personio(company, options):
    """English text where the employer wrote it, otherwise the advert's own language."""
    feeds, positions = personio_feed(company["id"], ("", "en")), {}
    for root in feeds:
        for job in root.iter("position"):
            body = "".join(f"<h4>{part.findtext('name') or ''}</h4>{part.findtext('value') or ''}" for part in job.iter("jobDescription"))
            key = job.findtext("id")
            if key and (body or key not in positions):
                positions[key] = (job, body)
    for key, (job, body) in positions.items():
        title, places, posted = job.findtext("name") or "", [office.text or "" for office in job.iter("office")], parse_date(job.findtext("createdAt"))
        if worth_reading(title) and countries_in(*places) and recent(posted, options):
            url = f"https://{company['id']}.jobs.personio.de/job/{key}"
            yield {"ref": key, "title": title, "places": places, "posted": posted, "html": body, "url": url, "apply": url}


# ---- 5f-4b. Teamtailor (common in the Nordic countries) -------------------------
def teamtailor(company, options):
    for job in teamtailor_feed(company["id"]):
        try:
            posted = parsedate_to_datetime(job["posted"])
            posted = posted if posted.tzinfo else posted.replace(tzinfo=UTC)
        except (TypeError, ValueError):
            posted = None
        if worth_reading(job["title"]) and countries_in(*job["places"]) and recent(posted, options):
            yield {"ref": job["link"].rstrip("/").rsplit("/", 1)[-1], "title": job["title"], "places": job["places"], "posted": posted, "html": job["html"], "url": job["link"], "apply": job["link"]}


# ---- 5f-5. Employers found by name ---------------------------------------------
def finder(company, options):
    yield from read_employers(READERS, options)


# ---- 5g. Arbeitnow (open feed, mostly Germany) ------------------------------
def arbeitnow(company, options):
    found = []
    for page_number in range(1, 13):
        rows = fetch_json("https://www.arbeitnow.com/api/job-board-api", params={"page": page_number}).get("data") or []
        for job in rows:
            options["employers"].setdefault(job["company_name"].strip(), None)  # its own career site is looked up too
            posted, places = parse_date(job.get("created_at")), [job.get("location") or ""]
            if worth_reading(job["title"]) and PYTHON.search(f"{job['title']} {job.get('description') or ''}") and countries_in(*places) and recent(posted, options):
                found.append({"ref": job["slug"], "company": job["company_name"], "title": job["title"], "places": places,
                       "posted": posted, "html": job.get("description"), "url": job["url"], "apply": job["url"],
                       "workplace": "Remote" if job.get("remote") else ""})
        oldest = parse_date(rows[-1].get("created_at")) if rows else None
        if not rows or (oldest and oldest < options["cutoff"]):
            break
    return add_real_dates(found, parse_date)


# ---- 5h. Optional feeds that need a free key ---------------------------------
def reed(company, options):
    auth = os.environ["REED_API_KEY"] + ":"
    base, found = "https://www.reed.co.uk/api/1.0", {}
    for skip in range(0, 500, 100):
        rows = fetch_json(f"{base}/search", basic_auth=auth, params={
            "keywords": "python", "resultsToTake": 100, "resultsToSkip": skip, "postedByDirectEmployer": "true"}).get("results") or []
        for row in rows:
            posted = _uk_date(row.get("date"))
            if worth_reading(row["jobTitle"]) and recent(posted, options):
                found[row["jobId"]] = (row, posted)
        if len(rows) < 100:
            break

    def load(key):
        row, posted = found[key]
        item = fetch_json(f"{base}/jobs/{key}", basic_auth=auth)
        low, high = row.get("minimumSalary"), row.get("maximumSalary")
        return {"ref": str(key), "company": row["employerName"], "title": row["jobTitle"], "posted": posted,
                "places": [row.get("locationName") or "United Kingdom"], "countries": ["GB"], "html": item.get("jobDescription"),
                "url": row["jobUrl"], "apply": item.get("externalUrl") or row["jobUrl"],
                "salary": f"£{low:,.0f}–£{high:,.0f}" if low and high else ""}

    yield from details(found, load)


def _uk_date(value):
    try:
        return datetime.strptime(value, "%d/%m/%Y").replace(tzinfo=UTC)
    except (TypeError, ValueError):
        return None


def adzuna(company, options):
    keys = {"app_id": os.environ["ADZUNA_APP_ID"], "app_key": os.environ["ADZUNA_APP_KEY"]}
    for code in ("gb", "de", "nl"):
        for page in range(1, 5):
            rows = fetch_json(f"https://api.adzuna.com/v1/api/jobs/{code}/search/{page}", params={
                **keys, "what": "python", "results_per_page": 50, "sort_by": "date",
                "max_days_old": options["max_age_days"]}).get("results") or []
            for job in rows:
                if worth_reading(job["title"]):
                    yield {"ref": str(job["id"]), "company": (job.get("company") or {}).get("display_name") or "Not named",
                           "title": re.sub(r"<[^>]+>", "", job["title"]), "posted": parse_date(job.get("created")),
                           "places": [(job.get("location") or {}).get("display_name") or ""], "countries": [code.upper()],
                           "html": f"{job.get('description') or ''}<p>Adzuna shows only the start of this advert. It matched your search for Python.</p>", "url": job["redirect_url"], "apply": job["redirect_url"], "partial": True}
            if len(rows) < 50:
                break


READERS = {"greenhouse": greenhouse, "lever": lever, "ashby": ashby, "workday": workday, "oracle": oracle,
           "smartrecruiters": smartrecruiters, "workable": workable, "successfactors": successfactors, "personio": personio, "teamtailor": teamtailor, "finder": finder, "arbeitnow": arbeitnow, "reed": reed, "adzuna": adzuna}
NEEDS_KEYS = {"reed": ["REED_API_KEY"], "adzuna": ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"]}


def career_link(company):
    """The page a person would open to see this employer's jobs, searching for Python where the site allows it in the link."""
    name, host = company.get("id") or "", company.get("host") or ""
    return {"greenhouse": f"https://boards.greenhouse.io/{name}", "lever": f"https://jobs.lever.co/{name}", "ashby": f"https://jobs.ashbyhq.com/{name}", "workable": f"https://apply.workable.com/{name}/",
            "smartrecruiters": f"https://careers.smartrecruiters.com/{name}?search=python", "workday": f"https://{host}/{company.get('site')}?q=python", "oracle": f"https://{host}/hcmUI/CandidateExperience/en/sites/{company.get('site')}/jobs?keyword=python",
            "successfactors": (company.get("pages") or [""])[0], "personio": f"https://{name}.jobs.personio.de/", "teamtailor": f"https://{name}.teamtailor.com/jobs", "finder": "", "arbeitnow": "https://www.arbeitnow.com/", "reed": "https://www.reed.co.uk/jobs/python-jobs", "adzuna": "https://www.adzuna.co.uk/search?q=python"}[company["system"]]


def make_options(settings, now, open_feed=False, employers=None, configured=()):
    """A company's own site lists only open jobs, so older ones still count. Job boards go stale sooner."""
    days = settings["job_board_age_days" if open_feed else "company_age_days"]
    return {"cutoff": now - timedelta(days=days), "max_age_days": days, "workday_limit": settings["workday_limit"], "workday_extra": settings.get("workday_extra", 60),
            "now": now, "lookups": settings.get("employer_lookups", 150), "employers": {} if employers is None else employers, "configured": configured, "notes": {}, "agency": lambda name: False}
