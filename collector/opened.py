"""Part 11: adverts this Mac has already downloaded. Kept only on the Mac, so Workday is asked for each advert once."""
from __future__ import annotations

import json
import threading
from datetime import timedelta

FIELDS = ("startDate", "location", "additionalLocations", "jobRequisitionLocation", "country", "externalUrl", "jobReqId", "title", "jobDescription", "remoteType")
REFRESH = timedelta(days=7)  # employers do edit adverts, so each is read again after a week


class Opened:
    def __init__(self, path, now):
        self.path, self.now, self.lock, self.used = path, now, threading.Lock(), {}
        try:
            self.saved = json.loads(path.read_text("utf-8"))
        except (OSError, ValueError):
            self.saved = {}

    def get(self, url):
        entry = self.saved.get(url)
        return entry["info"] if entry and entry["day"] > (self.now - REFRESH).date().isoformat() else None

    def keep(self, url, info):
        with self.lock:
            day = self.saved[url]["day"] if self.get(url) else self.now.date().isoformat()
            self.used[url] = {"day": day, "info": {field: info[field] for field in FIELDS if info.get(field)}}

    def save(self):
        """Adverts nobody asked for in two weeks are dropped."""
        old = (self.now - 2 * REFRESH).date().isoformat()
        kept = {url: entry for url, entry in self.saved.items() if entry["day"] > old}
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps({**kept, **self.used}), "utf-8")
