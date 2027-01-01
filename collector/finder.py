"""Part 12: find employers' own career feeds by name, so new companies join without anyone adding them.

Names come from config/employers.json and from every employer seen on a job board. Each name is tried once on the
public feeds of Personio, Teamtailor, Greenhouse, Lever and Ashby. What was found is remembered inside the locked data file."""
from __future__ import annotations

import xml.etree.ElementTree as ElementTree
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from . import dates
from .net import FetchError, fetch_json

ASK_AGAIN = timedelta(days=30)  # an employer without a feed today may have one later


def _lever(name, host="api.lever.co"):
    return fetch_json(f"https://{host}/v0/postings/{name}?mode=json&limit=1", timeout=15, attempts=1)


LOOK = (("personio", "", dates.personio), ("teamtailor", "", dates.teamtailor), ("greenhouse", "", dates.greenhouse), ("ashby", "", dates.ashby),
        ("lever", "api.lever.co", _lever), ("lever", "api.eu.lever.co", lambda name: _lever(name, "api.eu.lever.co")))


def find_feed(name):
    """The first public feed with open jobs under this employer's name, or None."""
    for system, host, look in LOOK:
        for guess in dates.feed_names(name):
            try:
                if look(guess):
                    return {"system": system, "id": guess, **({"host": host} if host else {})}
            except (FetchError, ElementTree.ParseError, KeyError, TypeError, ValueError):
                continue
    return None


def read_employers(readers, options):
    """Every known employer's jobs, after looking up a limited number of new names."""
    known, today = options["employers"], options["now"].date().isoformat()
    stale = (options["now"] - ASK_AGAIN).date().isoformat()
    fresh = [name for name, entry in list(known.items()) if not options["agency"](name) and (not entry or ("asked" in entry and entry["asked"] < stale))][:options["lookups"]]
    with ThreadPoolExecutor(10) as pool:
        for name, feed in zip(fresh, pool.map(find_feed, fresh)):
            known[name] = feed or {"asked": today}

    feeds, taken = {}, set(options["configured"])
    for name, entry in list(known.items()):  # the job board reader may be adding names right now
        key = (entry or {}).get("system"), (entry or {}).get("id")
        if key[0] and key not in taken:  # two spellings of one employer share a feed
            taken.add(key)
            feeds[name] = entry

    def read(name):
        try:
            return [{**job, "company": name, "ref": f"{feeds[name]['id']}/{job['ref']}"} for job in readers[feeds[name]["system"]]({"name": name, **feeds[name]}, options)]
        except FetchError as error:
            if str(error).endswith("404"):  # the employer moved elsewhere, so look again next time
                known[name] = None
            return None
        except (ElementTree.ParseError, KeyError, TypeError, ValueError, AttributeError):
            return None

    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(read, feeds))
    if feeds and sum(result is None for result in results) > len(feeds) / 2:
        raise FetchError("most of these career sites did not answer")
    waiting = sum(not entry and not options["agency"](name) for name, entry in list(known.items()))
    options["notes"]["finder"] = f"Reads {len(feeds)} more career sites, found by company name." + (f" {waiting} more names to look up." if waiting else "")
    return [job for result in results for job in result or []]
