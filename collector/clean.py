"""Part 2: turn advert HTML into a small safe subset, plus plain text."""
from __future__ import annotations

import html
import re
from html.parser import HTMLParser

_RENAME = {"b": "strong", "i": "em", "div": "p", "section": "p", "article": "p",
           "h1": "h4", "h2": "h4", "h3": "h4", "h5": "h4", "h6": "h4"}
_KEEP = {"p", "ul", "ol", "li", "strong", "em", "h4"}
_BLOCKS = {"p", "ul", "ol", "li", "h4"}
_DROP = {"script", "style", "iframe", "object", "svg", "form", "noscript", "head", "template"}


class _Cleaner(HTMLParser):
    """Allow-list cleaner. Every attribute is dropped and all text is escaped."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.stack, self.skip = [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in _DROP:
            self.skip += 1
            return
        if self.skip:
            return
        if tag == "br":
            self.out.append("<br>")
            return
        tag = _RENAME.get(tag, tag)
        if tag not in _KEEP:
            return
        if tag in ("p", "h4", "ul", "ol"):
            while self.stack and self.stack[-1] in ("p", "h4", "strong", "em"):
                self._close()
        if tag == "li":
            while self.stack and self.stack[-1] not in ("ul", "ol"):
                self._close()
            if not self.stack:
                self._open("ul")
        self._open(tag)

    def handle_startendtag(self, tag, attrs):
        if tag == "br" and not self.skip:
            self.out.append("<br>")

    def handle_endtag(self, tag):
        if tag in _DROP:
            self.skip = max(0, self.skip - 1)
            return
        tag = _RENAME.get(tag, tag)
        if not self.skip and tag in self.stack:
            while self.stack[-1] != tag:
                self._close()
            self._close()

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(re.sub(r"\s+", " ", data), quote=False))

    def _open(self, tag):
        self.stack.append(tag)
        self.out.append(f"<{tag}>")

    def _close(self):
        self.out.append(f"</{self.stack.pop()}>")

    def result(self):
        self.close()
        while self.stack:
            self._close()
        text = "".join(self.out)
        for _ in range(3):
            text = re.sub(r"<(p|h4|strong|em|li|ul|ol)>(\s|\xa0|<br>)*</\1>", "", text)
        return re.sub(r"(<br>\s*){3,}", "<br><br>", text).strip()


def clean_html(raw):
    """Return safe HTML. Accepts normal, entity-escaped, or plain-text adverts."""
    raw = raw or ""
    if "<" not in raw and "&lt;" in raw:
        raw = html.unescape(raw)
    if not re.search(r"<\w+[^>]*>", raw):
        raw = "".join(f"<p>{html.escape(part)}</p>" for part in re.split(r"\n\s*\n", raw) if part.strip())
        raw = raw.replace("\n", "<br>")
    parser = _Cleaner()
    parser.feed(raw)
    return parser.result()


def to_text(safe_html):
    """Plain text from cleaned HTML."""
    text = re.sub(r"<li>", "\n- ", safe_html)
    text = re.sub(r"<br>|</(p|h4|ul|ol)>", "\n", text)
    text = html.unescape(re.sub(r"<[^>]+>", "", text))
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()
