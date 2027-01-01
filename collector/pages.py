"""Part 10: read job lists and adverts from ordinary web pages, for employers without a feed."""
from __future__ import annotations

import re
from html.parser import HTMLParser

_VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
_HIDDEN = {"script", "style"}


class _Rows(HTMLParser):
    """Every link to a job, with the location written next to it."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.link, self.place, self.hidden = [], None, 0, 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in _HIDDEN:
            self.hidden += 1
        if tag == "a" and re.search(r"/job/.+/\d+/?$", attrs.get("href") or ""):
            self.link = attrs["href"]
            self.rows.append([self.link, "", ""])
        elif self.place and tag not in _VOID:
            self.place += 1
        elif self.rows and "joblocation" in (attrs.get("class") or "").lower().split():
            self.place = 1

    def handle_endtag(self, tag):
        if tag in _HIDDEN:
            self.hidden = max(0, self.hidden - 1)
        if tag == "a":
            self.link = None
        elif self.place and tag not in _VOID:
            self.place -= 1

    def handle_data(self, data):
        if self.rows and not self.hidden and (self.link or self.place):
            self.rows[-1][1 if self.link else 2] += data


def job_rows(page):
    """[(link, title, location)], each job once. The same job is often linked twice, for desktop and for phones."""
    reader, jobs = _Rows(), {}
    reader.feed(page)
    for link, title, place in reader.rows:
        title, place = (" ".join(text.split()) for text in (title, place))
        known = jobs.get(link, ("", ""))
        jobs[link] = (known[0] or title, known[1] or place)
    return [(link, title, place) for link, (title, place) in jobs.items() if title]


class _Body(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.out, self.depth, self.done, self.posted = [], 0, False, ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("itemprop") == "datePosted":
            self.posted = attrs.get("content") or attrs.get("datetime") or ""
        if self.depth:
            self.out.append(self.get_starttag_text())
            self.depth += tag not in _VOID
        elif not self.done and tag not in _VOID and (attrs.get("itemprop") == "description" or "jobdescription" in (attrs.get("class") or "").lower().split()):
            self.depth = 1

    def handle_startendtag(self, tag, attrs):
        if self.depth:
            self.out.append(f"<{tag}>")

    def handle_endtag(self, tag):
        if self.depth and tag not in _VOID:
            self.depth -= 1
            if self.depth:
                self.out.append(f"</{tag}>")
            else:
                self.done = True

    def handle_data(self, data):
        if self.depth:
            self.out.append(data)

    def handle_entityref(self, name):
        self.handle_data(f"&{name};")

    def handle_charref(self, name):
        self.handle_data(f"&#{name};")


def job_body(page):
    """(the advert's HTML, the posting date if the page gives one)"""
    reader = _Body()
    reader.feed(page)
    return "".join(reader.out).strip(), reader.posted
