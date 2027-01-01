"""Part 8: email new strong matches, once each. Run logs are public, so nothing here prints a job, company or address."""
from __future__ import annotations

import os
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from html import escape
from zoneinfo import ZoneInfo

from .sources import parse_date

RECENT = timedelta(days=2)  # some employers only give a date, and a late job is found early the next morning
MOST = 15
COUNTRIES = {"GB": "UK", "IE": "Ireland", "DE": "Germany", "NL": "Netherlands", "JP": "Japan"}
VISA = {"yes": "Mentions sponsorship", "unknown": "Sponsorship not mentioned"}


class AlertError(Exception):
    """A problem with sending, in words that are safe to show in a public log."""


def worth_sending(data, seen, switch, sent):
    """Strong matches first seen after alerts started and after the last email."""
    after = max(parse_date(time) for time in (switch.get("since"), sent.get("until")) if time)
    now, found = parse_date(data["updated"]), []
    for job in data["jobs"]:
        if job["fit"] != "strong" or job["visa"] == "no" or job.get("language"):
            continue
        first = min(parse_date(seen.get(advert["id"]) or job["firstSeen"]) for advert in [job, *job.get("copies", [])])
        if first > after and (not job["posted"] or now - parse_date(job["posted"]) <= RECENT):
            found.append(job)
    return sorted(found, key=lambda job: -job["score"])


def posted_text(job):
    if not job["posted"]:
        return "Posting date not given"
    when, word = parse_date(job["posted"]), "Listed on a job board" if job.get("listed") else "Posted"
    if (when.hour, when.minute) in {(0, 0), (12, 0)}:  # the source only gave a date
        return f"{word} {when:%A} {when.day} {when:%B}"
    when = when.astimezone(ZoneInfo("Europe/London"))
    return f"{word} {when:%A} {when.day} {when:%B}, {when:%H:%M} UK time" + (". The employer may have posted it earlier" if job.get("listed") else "")


def write_email(jobs, site):
    first = jobs[0]
    subject = f"Strong match: {first['title']} at {first['company']}" if len(jobs) == 1 else f"{len(jobs)} strong matches, including {first['title']} at {first['company']}"
    text, html = [], []
    for job in jobs[:MOST]:
        facts = [f"{job['location']} ({', '.join(COUNTRIES.get(code, code) for code in job['countries'])})", posted_text(job), f"Score {job['score']}", VISA.get(job["visa"], ""), job["salary"], f"Start from your {job['cv']} CV"]
        facts, page = [fact for fact in facts if fact], f"{site}#job-{job['id']}"
        text += [job["title"], job["company"], *facts, f"Apply: {job['apply']}", f"Full advert and tracker: {page}", ""]
        html.append(f'<div style="margin:0 0 28px"><h2 style="font-size:18px;margin:0 0 2px">{escape(job["title"])}</h2><p style="margin:0 0 8px"><strong>{escape(job["company"])}</strong></p>'
                    f'<p style="margin:0 0 12px;color:#4a5068">{"<br>".join(map(escape, facts))}</p>'
                    f'<a href="{escape(job["apply"])}" style="display:inline-block;background:#1f4bff;color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">Apply now</a>'
                    f'&nbsp;&nbsp; <a href="{escape(page)}" style="color:#1f4bff">Full advert and tracker</a></div>')
    more = f"And {len(jobs) - MOST} more on the site: {site}" if len(jobs) > MOST else ""
    note = "Each job is emailed once. To stop these emails, open My data on the site and change Email alerts."
    page = f'<div style="font:16px/1.5 system-ui,sans-serif;color:#10162b;max-width:600px">{"".join(html)}<p>{escape(more)}</p><p style="color:#4a5068;font-size:14px">{note}</p></div>'
    return " ".join(subject.split())[:180], "\n".join([*text, more, note]), page


def send(subject, text, html=None):
    to = os.environ.get("SITE_EMAIL", "").strip()
    sender = os.environ.get("ALERT_FROM", "").strip() or to
    password = "".join(os.environ.get("ALERT_APP_PASSWORD", "").split())
    if not password:
        raise AlertError("The ALERT_APP_PASSWORD secret is missing. The README explains how to add it")
    message = EmailMessage()
    message["Subject"], message["From"], message["To"] = subject, f"Job finder <{sender}>", to
    message.set_content(text)
    if html:
        message.add_alternative(html, subtype="html")
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30, context=ssl.create_default_context()) as server:
            server.login(sender, password)
            server.send_message(message)
    except smtplib.SMTPAuthenticationError:
        raise AlertError("Gmail didn't accept the sign-in. Check ALERT_APP_PASSWORD, and that it belongs to the sending Gmail address") from None
    except (smtplib.SMTPException, OSError) as error:
        raise AlertError(f"The email could not be sent ({type(error).__name__})") from None


def welcome():
    """Sent once, when alerts start. It proves the set-up works."""
    send("Job finder alerts are on", "From now on, you get an email when a check finds a new strong match.\n\n"
         "Each job is emailed once. Checks that find nothing new send nothing.")


def switch_to(on, now=None):
    """For pausing alerts. Turning them back on sends an email first, so a wrong setting shows up at once."""
    now = now or datetime.now(timezone.utc)
    if on:
        welcome()
    return {"on": on, "since": now.isoformat(timespec="seconds")}
