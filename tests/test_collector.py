"""Runs without internet: every reader is fed replies shaped like the real ones."""
import json
import re
import shutil
import ssl
import subprocess
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
import urllib.error
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from collector import alerts, dates, due, net, pipeline, sources
from collector.clean import clean_html, to_text
from collector.lock import LockError, credentials, seal, unseal
from collector.logos import _own_domain, advert_domains, collect_logos, image_type
from collector.net import FetchError
from collector.places import countries_in
from collector.sources import parse_date
from collector.scoring import assess, local_language, title_matches, visa_status, worth_reading

NOW = datetime(2026, 12, 31, 12, tzinfo=timezone.utc)
ROOT = Path(__file__).resolve().parent.parent
SETTINGS = {"company_age_days": 180, "job_board_age_days": 30, "max_jobs": 10, "workday_limit": 600, "parallel_sources": 2}
OPTIONS = sources.make_options(SETTINGS, NOW)
JD = "<p>Build pricing engines in Python with FastAPI, pandas and SQL. Python services on AWS. We offer visa sponsorship.</p>"


def day(n):
    return (NOW - timedelta(days=n)).isoformat()


class Places(unittest.TestCase):
    def test_wanted(self):
        for text, code in [("LONDON, LONDON, United Kingdom", "GB"), ("GBR-Edinburgh", "GB"), ("Glasgow Campus", "GB"), ("Belfast, Northern Ireland", "GB"),
                           ("Dublin, Ireland", "IE"), ("Berlin; Freiburg", "DE"), ("München", "DE"), ("Amsterdam", "NL"), ("Tokyo, Japan", "JP"), ("GB", "GB")]:
            self.assertEqual(countries_in(text), [code], text)

    def test_unwanted(self):
        for text in ["Cambridge, MA", "Dublin, OH", "London, Ontario, Canada", "Birmingham, AL", "Kyiv, Ukraine", "Remote - US", "3 Locations", "Manchester, New Hampshire, United States"]:
            self.assertEqual(countries_in(text), [], text)

    def test_many(self):
        self.assertEqual(countries_in("New York, NY; London", "Berlin or Amsterdam"), ["GB", "DE", "NL"])

    def test_all_of_europe(self):
        for text, code in {"Paris": "FR", "Madrid, Spain": "ES", "Lisboa": "PT", "Milan, Italy": "IT", "Ghent": "BE", "Luxembourg": "LU", "Wien": "AT", "Zürich": "CH", "Stockholm, Sweden": "SE", "Copenhagen": "DK", "Oslo": "NO", "Espoo": "FI",
                           "Kraków": "PL", "Brno": "CZ", "Bratislava": "SK", "Budapest": "HU", "Cluj-Napoca": "RO", "Sofia": "BG", "Sophia Antipolis": "FR", "Athens, Greece": "GR", "Limassol": "CY", "Malta": "MT", "Zagreb": "HR", "Ljubljana": "SI", "Tallinn": "EE",
                           "Riga": "LV", "Vilnius": "LT", "Remote - Europe": "EU", "EMEA": "EU", "Remote, EU": "EU", "European Union": "EU"}.items():
            self.assertEqual(countries_in(text), [code], text)
        self.assertEqual(countries_in("Remote - Europe", "Berlin"), ["DE"])
        for text in ["Paris, TX", "Athens, GA", "Naples, FL", "Vienna, VA", "Porto Alegre, Brazil", "Rome, New York", "Barcelona, Venezuela", "Lima, Peru", "Valencia, CA", "Eugene, OR", "Florence, South Carolina, United States"]:
            self.assertEqual(countries_in(text), [], text)


class Scoring(unittest.TestCase):
    def test_titles(self):
        for title in ["Senior Python Engineer", "Data Engineer", "Quantitative Developer", "Lead Software Engineer - Java / Python", "Process Improvement Actuary",
                      "Backend Engineer", "Software Engineer III", "Middle Office Developer"]:
            self.assertTrue(title_matches(title), title)
        for title in ["Java Developer", "Junior Python Developer", "Software Engineering Intern", "Engineering Manager", "Senior iOS Engineer", "DevOps Engineer",
                      "Sales Engineer", "Site Reliability Engineer", "Marketing Lead", "Go Developer", "QA Automation Engineer", "Mechanical Engineer"]:
            self.assertFalse(title_matches(title), title)

    def test_any_job_that_mentions_python_is_kept(self):
        for title in ["Solutions Engineer", "Risk Analyst", "DevOps Engineer", "Engineering Manager", "Internal Tools Developer", "Data Scientist"]:
            self.assertTrue(worth_reading(title), title)
        for title in ["Software Engineering Intern", "Werkstudent Data", "PhD Internship", "Trainee Developer"]:
            self.assertFalse(worth_reading(title), title)
        text = "Requirements\nStrong Python and SQL\nDocker and AWS\nWe build pricing tools in Python. Python everywhere."
        usual, other = assess("Data Engineer", text), assess("Account Director", text)
        self.assertEqual(usual["score"] - other["score"], 25)
        self.assertIn("Job title is outside your usual roles", other["watch"])
        self.assertIsNone(assess("Risk Analyst", "Excel and VBA"))

    def test_visa(self):
        for text in ["We offer visa sponsorship and relocation.", "Visa support provided", "We can sponsor Skilled Worker visas", "Happy to sponsor"]:
            self.assertEqual(visa_status(text), "yes", text)
        for text in ["We are unable to offer visa sponsorship.", "Sponsorship is not available for this role", "You must be able to work without visa sponsorship",
                     "We do not sponsor work permits", "This role does not offer visa sponsorship", "Unfortunately no visa sponsorship"]:
            self.assertEqual(visa_status(text), "no", text)
        for text in ["You must have the right to work in the UK", "Our sponsor bank is Barclays", "We work with Visa and Mastercard"]:
            self.assertEqual(visa_status(text), "unknown", text)

    def test_language(self):
        self.assertEqual(local_language("Fluent German and English required"), "German")
        written = {"French": "Vous rejoignez une équipe qui développe des services en Python pour les clients et vous travaillez avec nous sur la plateforme.", "Spanish": "Buscamos una persona para el equipo de datos con experiencia en Python y que quiera trabajar con los clientes.",
                   "Polish": "Szukamy osoby z doświadczeniem w Python, praca w zespole jest dla Ciebie oraz dla nas ważna.", "Swedish": "Vi söker dig som vill utveckla tjänster i Python och som trivs med att arbeta på ett team för våra kunder.",
                   "Italian": "Cerchiamo una persona con esperienza in Python che lavori con il team dei dati e sviluppi servizi nel cloud.", "Portuguese": "Procuramos uma pessoa para a nossa equipa em Lisboa com experiência em Python e que goste de dados.",
                   "Czech": "Hledáme vývojáře, který se nebojí Pythonu, pro náš tým, a nabízíme práce na projektu, který je pro nás důležitý.", "Greek": "Αναζητούμε μηχανικό λογισμικού με εμπειρία σε Python για την ομάδα μας"}
        for name, text in written.items():
            self.assertEqual(local_language(text), name)
        self.assertEqual(local_language("You need fluent French and English."), "French")
        self.assertEqual(local_language("Polish at C1 level"), "Polish")
        for text in ["Spanish is a plus", "Strong attention to detail and polish", "An Italian coffee machine and a strong team", "We have offices in Paris and a French bakery nearby"]:
            self.assertIsNone(local_language(text), text)
        self.assertEqual(local_language("Japanese (N2) required"), "Japanese")
        self.assertEqual(local_language("Wir suchen eine Person, die mit uns und für die Kunden arbeitet und das Team ist"), "German")
        for text in ["German is a plus", "Fluent English. No German required", "Strong Python skills", "Fluent German is nice to have"]:
            self.assertIsNone(local_language(text), text)

    def test_ranking(self):
        best = assess("Senior Python Engineer", to_text(clean_html(JD)))
        weak = assess("Software Engineer", "Java Java Java Java. Some Python. Kubernetes and Terraform. We cannot offer visa sponsorship.")
        self.assertEqual(best["fit"], "strong")
        self.assertEqual((weak["fit"], weak["visa"]), ("stretch", "no"))
        self.assertIsNone(assess("Software Engineer", "Only Java here"))


class Cleaning(unittest.TestCase):
    def test_unsafe_markup_is_removed(self):
        out = clean_html('<p onclick="x()">Hi <script>alert(1)</script><a href="javascript:x">link</a><img src=x onerror=y> &lt;script&gt;bad()&lt;/script&gt;</p>')
        self.assertNotRegex(out, r"onclick|<script|<a|<img|javascript:")
        self.assertIn("&lt;script&gt;", out)

    def test_escaped_and_plain(self):
        self.assertEqual(clean_html("&lt;p&gt;Hello &amp;amp; bye&lt;/p&gt;"), "<p>Hello &amp; bye</p>")
        self.assertEqual(clean_html("One\n\nTwo"), "<p>One</p><p>Two</p>")
        self.assertEqual(clean_html("<div><ul><li>A<li>B</ul></div>"), "<ul><li>A</li><li>B</li></ul>")


def fake(routes):
    def reply(url, **options):
        for part, value in routes:
            if part in url:
                return value(url, options) if callable(value) else value
        raise FetchError(f"no route for {url}")
    return reply


class Readers(unittest.TestCase):
    def read(self, company, routes):
        with mock.patch.object(sources, "fetch_json", fake(routes)):
            jobs = list(sources.READERS[company["system"]](company, OPTIONS))
        built = [pipeline.build_job(raw, company, {}, NOW) for raw in jobs]
        self.assertTrue(all(built))
        return built

    def test_greenhouse(self):
        row = lambda i, title, place, age: {"id": i, "title": title, "location": {"name": place}, "first_published": day(age), "content": JD.replace("<", "&lt;"), "absolute_url": f"https://x.io/{i}"}
        jobs = self.read({"name": "A", "system": "greenhouse", "id": "a"}, [("boards-api", {"jobs": [
            row(1, "Python Engineer", "London", 2), row(2, "Python Engineer", "New York", 2), row(3, "Python Engineer", "London", 200), row(4, "Chef", "London", 1), row(5, "Python Developer", "London", 100)]})])
        self.assertEqual([j["ref"] for j in jobs], ["1", "4", "5"])  # the advert mentions Python, so the unusual title stays
        self.assertIn("<p>Build", jobs[0]["jd"])

    def test_lever_and_ashby(self):
        lever = self.read({"name": "L", "system": "lever", "id": "l"}, [("lever", [{"id": "z", "text": "Data Engineer", "categories": {"location": "Dublin", "allLocations": ["Dublin", "Berlin"]},
            "createdAt": int((NOW - timedelta(days=1)).timestamp() * 1000), "description": JD, "lists": [{"text": "Skills", "content": "<li>Python</li>"}], "hostedUrl": "https://l.co/z", "applyUrl": "https://l.co/z/apply"}])])
        self.assertEqual((lever[0]["countries"], lever[0]["apply"]), (["IE", "DE"], "https://l.co/z/apply"))
        self.assertIn("<h4>Skills</h4><ul><li>Python</li></ul>", lever[0]["jd"])
        ashby = self.read({"name": "S", "system": "ashby", "id": "s"}, [("ashby", {"jobs": [{"id": "q", "title": "Backend Engineer", "location": "Head office", "address": {"postalAddress": {"addressCountry": "Netherlands"}},
            "secondaryLocations": [], "publishedAt": day(0), "isListed": True, "descriptionHtml": JD, "jobUrl": "https://a.co/q", "applyUrl": "https://a.co/q/application", "workplaceType": "Hybrid"}]})])
        self.assertEqual(ashby[0]["countries"], ["NL"])

    def test_successfactors(self):
        row = lambda n, title, place: f'''<tr class="data-row"><td><span class="jobTitle"><a href="/Nomura/job/London-{n}/{n}/" class="jobTitle-link">{title}</a></span>
            <div class="jobdetail-phone"><a href="/Nomura/job/London-{n}/{n}/">{title}</a><span class="jobLocation visible-phone">{place}</span></div></td><td><span class="jobLocation"> {place} </span></td></tr>'''
        pages = {"list": "<table>" + row(11, "Quant Developer &amp; AI", "London, GB, EC4R 3AB") + row(12, "Python Developer", "Mumbai, IN") + row(13, "Python Developer", "Tokyo, JP") + "</table>",
                 "advert": f'<h1>x</h1><meta itemprop="datePosted" content="2026-12-20"><span itemprop="description"><div>{JD}<br><img src=x><ul><li>SQL &amp; pandas</li></ul></div></span><p>Footer</p>'}
        with mock.patch.object(sources, "fetch_bytes", lambda url: pages["advert" if "/job/" in url else "list"].encode()):
            jobs = self.read({"name": "N", "system": "successfactors", "id": "n", "pages": ["https://careers.n.com/Nomura/go/E/1/"]}, [])
        self.assertEqual([(j["ref"], j["title"], j["countries"], j["url"]) for j in jobs], [("11", "Quant Developer & AI", ["GB"], "https://careers.n.com/Nomura/job/London-11/11/"), ("13", "Python Developer", ["JP"], "https://careers.n.com/Nomura/job/London-13/13/")])
        self.assertIn("<li>SQL &amp; pandas</li>", jobs[0]["jd"])
        self.assertNotIn("Footer", jobs[0]["jd"])
        self.assertTrue(jobs[0]["posted"].startswith("2026-12-20"))
        with mock.patch.object(sources, "fetch_bytes", lambda url: b"<html>Loading</html>"), self.assertRaises(FetchError):
            list(sources.READERS["successfactors"]({"name": "N", "pages": ["https://careers.n.com/x/"]}, OPTIONS))

    def test_workday(self):
        rows = [{"title": "Python Developer", "externalPath": "/job/Glasgow-Campus/P_1", "locationsText": "Glasgow Campus", "postedOn": "Posted Yesterday"},
                {"title": "Python Developer", "externalPath": "/job/Pune/P_2", "locationsText": "Pune", "postedOn": "Posted Today"},
                {"title": "Python Developer", "externalPath": "/job/X/P_3", "locationsText": "2 Locations", "postedOn": "Posted Today"},
                {"title": "Python Developer", "externalPath": "/job/London/P_4", "locationsText": "London", "postedOn": "Posted 30+ Days Ago"}]
        info = lambda path, place, code: {"jobPostingInfo": {"title": "Python Developer", "location": place, "additionalLocations": ["Dublin, Ireland"] if path == "P_3" else [], "startDate": "2026-12-30", "jobReqId": path,
            "jobDescription": JD, "externalUrl": f"https://b.wd3.myworkdayjobs.com/S{path}", "jobRequisitionLocation": {"country": {"alpha2Code": code}}}}
        jobs = self.read({"name": "B", "system": "workday", "host": "b.wd3.myworkdayjobs.com", "site": "S"}, [
            ("P_1", info("P_1", "Glasgow Campus", "GB")), ("P_3", info("P_3", "Pune", "IN")), ("P_4", info("P_4", "London", "GB")), ("/jobs", {"total": 4, "jobPostings": rows})])
        self.assertEqual([(j["ref"], j["countries"]) for j in jobs], [("P_1", ["GB"]), ("P_3", ["IE"]), ("P_4", ["GB"])])

    def test_oracle(self):
        rows = [{"Id": "210000001", "Title": "Lead Software Engineer - Python", "PostedDate": "2026-12-30", "PrimaryLocation": "GLASGOW, United Kingdom", "PrimaryLocationCountry": "GB", "secondaryLocations": []},
                {"Id": "210000002", "Title": "Lead Software Engineer - Python", "PostedDate": "2026-12-30", "PrimaryLocation": "Plano, TX", "PrimaryLocationCountry": "US", "secondaryLocations": []}]
        jobs = self.read({"name": "J", "system": "oracle", "host": "j.fa.oraclecloud.com", "site": "CX_1001"}, [
            ("RequisitionDetails", {"items": [{"Title": rows[0]["Title"], "ExternalPostedStartDate": "2026-12-30T10:00:00+00:00", "ExternalDescriptionStr": JD}]}), ("Requisitions", {"items": [{"requisitionList": rows}]})])
        self.assertEqual([j["ref"] for j in jobs], ["210000001"])
        self.assertTrue(jobs[0]["url"].endswith("/CX_1001/job/210000001"))

    def test_smartrecruiters_and_arbeitnow(self):
        row = {"id": "77", "name": "Python Developer", "releasedDate": day(1), "location": {"city": "London", "country": "gb", "fullLocation": "London, England, United Kingdom", "hybrid": True}}
        jobs = self.read({"name": "G", "system": "smartrecruiters", "id": "G"}, [("/postings/77", {"postingUrl": "https://jobs.smartrecruiters.com/G/77?x=1", "jobAd": {"sections": {"jobDescription": {"title": "Job", "text": JD}}}}),
            ("/postings", {"totalFound": 1, "content": [row]})])
        self.assertEqual((jobs[0]["url"], jobs[0]["workplace"]), ("https://jobs.smartrecruiters.com/G/77", "Hybrid"))
        work = self.read({"name": "W", "system": "workable", "id": "w"}, [("workable", {"jobs": [{"title": "Python Engineer", "shortcode": "AB12", "published_on": "2026-12-20", "url": "https://apply.workable.com/j/AB12",
            "locations": [{"country": "United Kingdom", "city": "London"}], "description": JD}]})])
        self.assertEqual((work[0]["ref"], work[0]["location"]), ("AB12", "London, United Kingdom"))
        feed = lambda url, options: {"data": [{"slug": "a", "company_name": "Acme", "title": "Python Developer", "location": "Berlin", "created_at": NOW.timestamp(), "description": JD, "url": "https://www.arbeitnow.com/a"}] if options["params"]["page"] == 1 else []}
        self.assertEqual(self.read({"name": "Arbeitnow", "system": "arbeitnow"}, [("arbeitnow", feed)])[0]["company"], "Acme")


EMAIL, CODE = "me@example.com", "plum-Orbit-77-lantern"


class Lock(unittest.TestCase):
    def test_only_the_right_pair_opens_it(self):
        data = seal({"jobs": ["Secret employer"]}, EMAIL, CODE, "me/site")
        self.assertNotIn(b"Secret", data)
        self.assertEqual(unseal(data, " ME@example.com ", CODE), {"jobs": ["Secret employer"]})
        for email, code in [(EMAIL, CODE + "x"), ("you@example.com", CODE), (EMAIL, CODE.lower()), (CODE, EMAIL)]:
            with self.assertRaises(LockError):
                unseal(data, email, code)
        with self.assertRaises(LockError):
            unseal(data[:-1] + bytes([data[-1] ^ 1]), EMAIL, CODE)
        self.assertNotEqual(data, seal({"jobs": ["Secret employer"]}, EMAIL, CODE, "me/site"))

    def test_missing_or_weak_secrets_are_refused_without_showing_them(self):
        for email, code in [("", ""), (EMAIL, ""), ("", CODE), (EMAIL, "123456"), (EMAIL, "1111111111111111111"), ("nobody", CODE)]:
            with self.assertRaises(LockError) as caught:
                credentials({"SITE_EMAIL": email, "SITE_CODE": code})
            self.assertFalse(code and code in str(caught.exception))
        self.assertEqual(credentials({"SITE_EMAIL": EMAIL, "SITE_CODE": CODE + "\n"}), (EMAIL, CODE))


class Pacing(unittest.TestCase):
    def test_a_rate_limited_service_is_slowed_then_left_alone(self):
        refusal = urllib.error.HTTPError("https://a.wd1.myworkdayjobs.com", 429, "slow down", {}, None)
        with mock.patch.dict(net.PACES, {"myworkdayjobs.com": net._Pace(0, patience=2)}), mock.patch.object(net, "WAIT_AFTER_429", 0), \
                mock.patch.object(net.urllib.request, "urlopen", side_effect=refusal) as calls:
            for employer in "abc":
                with self.assertRaises(FetchError):
                    net.fetch_json(f"https://{employer}.wd1.myworkdayjobs.com/jobs")
            self.assertEqual(calls.call_count, 2)

    def test_busy_sites_get_another_try_and_adverts_are_downloaded_once(self):
        listing = {"total": 1, "jobPostings": [{"title": "Python Developer", "externalPath": "/job/London/R1", "locationsText": "London", "postedOn": "Posted Today"}]}
        info = {"jobPostingInfo": {"title": "Python Developer", "location": "London", "startDate": "2026-12-30", "jobReqId": "R1", "jobDescription": JD, "externalUrl": "https://b.wd3.myworkdayjobs.com/S/R1"}}
        asked = []
        def reply(url, **_):
            asked.append(url)
            if "busy" in url and sum("busy" in one for one in asked) < 2:
                raise FetchError(f"busy: {net.BUSY}")
            return info if url.endswith("/R1") else listing
        companies = [{"name": name, "system": "workday", "host": f"{name}.wd3.myworkdayjobs.com", "site": "S"} for name in ("calm", "busy")]
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(sources, "fetch_json", reply), mock.patch("builtins.print"), mock.patch.object(pipeline.time, "sleep") as sleep, \
                mock.patch.dict(net.PACES, {"myworkdayjobs.com": net._Pace(0)}):
            check = lambda when: pipeline.check_workday(companies, SETTINGS, {}, when, pipeline.Opened(Path(folder) / "cache/w.json", when))
            first = check(NOW)
            self.assertEqual([(len(jobs), status["ok"]) for jobs, status in first], [(1, True), (1, True)])
            self.assertEqual(sleep.call_count, 1)
            opened = lambda: sum(url.endswith("/R1") for url in asked)
            self.assertEqual(opened(), 2)
            again = check(NOW + timedelta(days=1))
            self.assertEqual((opened(), again[0][0][0]["jd"]), (2, first[0][0][0]["jd"]))
            check(NOW + timedelta(days=9))
            self.assertEqual(opened(), 4)  # read again after a week, in case the advert was edited

    def test_unlikely_titles_are_opened_a_few_at_a_time(self):
        titles = ["Risk Analyst"] * 5 + ["Python Developer"]
        listing = {"total": 6, "jobPostings": [{"title": title, "externalPath": f"/job/London/R{n}", "locationsText": "London", "postedOn": "Posted Today"} for n, title in enumerate(titles)]}
        reply = lambda url, **_: listing if url.endswith("/jobs") else {"jobPostingInfo": {"title": titles[int(url[-1])], "location": "London", "startDate": "2026-12-30", "jobReqId": url[-2:], "jobDescription": JD}}
        company = {"name": "W", "system": "workday", "host": "w.wd3.myworkdayjobs.com", "site": "S"}
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(sources, "fetch_json", reply):
            counts = []
            for when in (NOW, NOW + timedelta(hours=10), NOW + timedelta(hours=20)):
                opened = pipeline.Opened(Path(folder) / "w.json", when)
                jobs = list(sources.workday(company, {**sources.make_options({**SETTINGS, "workday_extra": 2}, when), "opened": opened}))
                opened.save(); counts.append(len(jobs)); self.assertIn("Python Developer", [job["title"] for job in jobs])
        self.assertEqual(counts, [3, 5, 6])

    def test_every_source_has_a_career_link(self):
        for company in json.loads((ROOT / "config/companies.json").read_text("utf-8")):
            self.assertTrue(pipeline.web_link(sources.career_link(company)) or company["system"] == "finder", company)
        for place in json.loads((ROOT / "config/platforms.json").read_text("utf-8")):
            self.assertTrue(place["why"] and all(pipeline.web_link(url) for _, url in place["links"]), place)


class Certificates(unittest.TestCase):
    def test_checks_stay_on_everywhere(self):
        for system in ("linux", "darwin"):
            net.trusted.cache_clear()
            with mock.patch.object(net.sys, "platform", system):
                context = net.trusted()
            self.assertEqual((context.verify_mode, context.check_hostname), (ssl.CERT_REQUIRED, True))
        with mock.patch.object(net.sys, "platform", "darwin"), mock.patch.dict("sys.modules", {"truststore": None}):
            net.trusted.cache_clear()
            self.assertTrue(net.trusted().get_ca_certs())
        net.trusted.cache_clear()


class Logos(unittest.TestCase):
    def test_only_real_images_of_a_usable_size(self):
        png = lambda size: b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + size.to_bytes(4, "big") * 2 + b"\0" * 9
        self.assertEqual(image_type(png(128)), ".png")
        self.assertIsNone(image_type(png(16)))
        self.assertIsNone(image_type(b"<svg onload=alert(1)>"))

    def test_saved_logo_is_reused_and_a_missing_one_is_skipped(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch("builtins.print"), \
                mock.patch("collector.logos.urllib.request.urlopen", side_effect=TimeoutError):
            (Path(folder) / "acme-com.png").write_bytes(b"x")
            self.assertEqual(collect_logos({"Acme": "acme.com", "Other": "other.com"}, folder), {"Acme": "acme-com.png"})


    def test_website_is_taken_from_the_advert_only_when_it_fits_the_name(self):
        seen = advert_domains('<a href="https://www.acme-labs.com/jobs">x</a> mail@partner.de https://jobs.lever.co/acme https://linkedin.com/acme')
        self.assertEqual(seen, ["acme-labs.com", "partner.de"])
        self.assertEqual(_own_domain("Acme Labs GmbH", seen), "acme-labs.com")
        self.assertIsNone(_own_domain("Other GmbH", seen))
        self.assertEqual(_own_domain("Foo Bar Ltd", ["careers.foobar.co.uk"]), "foobar.co.uk")


class MacCheck(unittest.TestCase):
    """Workday is read on the Mac, handed over as a locked file, then merged on GitHub."""

    def test_hand_over(self):
        info = {"jobPostingInfo": {"title": "Python Developer", "location": "London", "startDate": "2026-12-30", "jobReqId": "R1", "jobDescription": JD, "externalUrl": "https://b.wd3.myworkdayjobs.com/S/R1"}}
        listing = {"total": 1, "jobPostings": [{"title": "Python Developer", "externalPath": "/job/London/R1", "locationsText": "London", "postedOn": "Posted Today"}]}
        board = {"jobs": [{"id": 1, "title": "Python Engineer", "location": {"name": "London"}, "first_published": day(1), "content": JD, "absolute_url": "https://x.io/1"}]}
        everything = fake([("/job/London/R1", info), ("myworkdayjobs", listing), ("/a/", board)])
        no_workday = fake([("/a/", board)])
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pipeline.write_json(root / "config/settings.json", SETTINGS)
            pipeline.write_json(root / "config/companies.json", [{"name": "A", "system": "greenhouse", "id": "a"}, {"name": "B", "system": "workday", "host": "b.wd3.myworkdayjobs.com", "site": "S"}])
            read = lambda: unseal((root / "site/data/jobs.bin").read_bytes(), EMAIL, CODE)
            secrets = {"SITE_EMAIL": EMAIL, "SITE_CODE": CODE, "GITHUB_ACTIONS": "true"}
            def run(when, routes, *arguments, **changes):
                with mock.patch.object(pipeline, "ROOT", root), mock.patch("builtins.print"), mock.patch.object(sources, "fetch_json", routes), \
                        mock.patch.dict("os.environ", {**secrets, **changes}):
                    return pipeline.main(when, arguments)
            problem = lambda: next(s for s in read()["sources"] if s["name"] == "B").get("problem", "")
            self.assertEqual(run(NOW, no_workday), 0)
            self.assertIn("Waiting for the first check", problem())
            self.assertEqual(run(NOW, everything, "--for-site"), 0)
            self.assertNotIn(b"Python", (root / "state/extra.bin").read_bytes())
            self.assertEqual(run(NOW + timedelta(hours=1), no_workday), 0)
            self.assertEqual(sorted(j["company"] for j in read()["jobs"]), ["A", "B"])
            self.assertNotIn("websites", read()["jobs"][0])
            self.assertEqual(run(NOW + timedelta(hours=2), no_workday, "--for-site"), 1)
            self.assertEqual(run(NOW + timedelta(days=3), no_workday), 0)
            self.assertIn("3 days ago", problem())
            self.assertEqual(run(NOW + timedelta(days=8), no_workday), 0)
            self.assertEqual([j["company"] for j in read()["jobs"]], ["A"])
            self.assertEqual(run(NOW, no_workday, SITE_CODE="another-Long-Code-99"), 0)

    def test_the_longest_waiting_workday_site_goes_first(self):
        info = {"jobPostingInfo": {"title": "Python Developer", "location": "London", "startDate": "2026-12-30", "jobReqId": "R1", "jobDescription": JD}}
        listing = {"total": 1, "jobPostings": [{"title": "Python Developer", "externalPath": "/job/London/R1", "locationsText": "London", "postedOn": "Posted Today"}]}
        order, allowed = [], 1
        def reply(url, **_):
            name = url.split("//")[1][0]
            if name not in order:
                order.append(name)
            if order.index(name) >= allowed:
                raise FetchError(f"{name}: {net.BUSY}")
            return info if url.endswith("R1") else listing
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pipeline.write_json(root / "config/settings.json", SETTINGS)
            pipeline.write_json(root / "config/companies.json", [{"name": name, "system": "workday", "host": f"{name}.wd3.myworkdayjobs.com", "site": "S"} for name in "abc"])
            firsts = []
            for hour in (0, 10, 20, 50):
                order.clear()
                with mock.patch.object(pipeline, "ROOT", root), mock.patch("builtins.print"), mock.patch.object(sources, "fetch_json", reply), mock.patch.object(pipeline, "ThreadPoolExecutor", lambda _: ThreadPoolExecutor(1)), \
                        mock.patch.object(pipeline.time, "sleep"), mock.patch.dict(net.PACES, {"myworkdayjobs.com": net._Pace(0)}), mock.patch.dict("os.environ", {"SITE_EMAIL": EMAIL, "SITE_CODE": CODE}):
                    self.assertEqual(pipeline.main(NOW + timedelta(hours=hour), ["--for-site"]), 0)
                firsts.append(order[0])
                extra = unseal((root / "state/extra.bin").read_bytes(), EMAIL, CODE)
            self.assertEqual(firsts, ["a", "b", "c", "a"])
            states = {status["name"]: (status["ok"], status.get("why", status.get("problem", ""))) for status in extra["sources"]}
            self.assertEqual((states["a"], states["b"][0], states["c"][0]), ((True, ""), False, True))
            self.assertIn("Last read", states["c"][1])
            self.assertEqual(len(extra["jobs"]), 3)


class Pipeline(unittest.TestCase):
    TEXT = " ".join(f"word{n}" for n in range(300))

    def job(self, number=1, **changes):
        base = {"id": f"id{number}", "ref": f"21000000{number}", "firstSeen": f"2026-12-0{number}", "source": "greenhouse", "partial": False, "jd": f"<p>{self.TEXT}</p>",
                "title": "Python Engineer", "company": "Acme Ltd", "countries": ["GB"], "location": "London"}
        return {**base, **changes}

    def test_duplicates(self):
        kept = pipeline.remove_duplicates([self.job(4, source="arbeitnow", company="ACME", jd="<p>Short copy</p>"), self.job(1), self.job(2, location="Leeds"),
                                           self.job(3, countries=["DE"], location="Berlin")])
        self.assertEqual(sorted(j["location"] for j in kept), ["Berlin", "London; Leeds"])
        self.assertTrue(all(j["source"] == "greenhouse" and "group" not in j for j in kept))
        london = next(j for j in kept if j["countries"] == ["GB"])
        self.assertEqual([c["id"] for c in london["copies"]], ["id2", "id4"])

    def test_separate_openings_with_one_title_are_all_shown(self):
        other_team = f"<p>{self.TEXT.replace('word1', 'team1', 60)}</p>"  # most of the text is shared, as with company boilerplate
        small_edit = f"<p>{self.TEXT.replace('word150 ', 'edited ')}</p>"
        kept = pipeline.remove_duplicates([self.job(1), self.job(2, jd=other_team), self.job(3, jd=small_edit)])
        self.assertEqual([j["id"] for j in kept], ["id1", "id2"])
        self.assertEqual(len({j["group"] for j in kept}), 1)
        self.assertEqual(len(pipeline.remove_duplicates([self.job(1, jd=""), self.job(2, jd="")])), 2)  # nothing to compare, so nothing is hidden

    def test_one_advert_in_two_cities_is_shown_once(self):
        advert = lambda city: "<p>" + " ".join(f"word{n}" if n % 20 else city for n in range(100)) + "</p>"
        self.assertEqual(len(pipeline.remove_duplicates([self.job(1, jd=advert("London")), self.job(2, location="Leeds", jd=advert("Leeds"))])), 1)

    def test_alerts_send_each_new_strong_match_once(self):
        at = lambda hours: (NOW + timedelta(hours=hours)).isoformat(timespec="seconds")
        def job(number, **changes):
            return self.job(number, **{"fit": "strong", "visa": "unknown", "language": "", "score": 90, "posted": at(0), "firstSeen": at(1), "salary": "", "cv": "Python", "apply": "https://x.io/?a=1&b=2", **changes})
        jobs = [job(1), job(2, fit="good"), job(3, visa="no"), job(4, language="German"), job(5, posted=at(-72)), job(6, firstSeen=at(-5)), job(7, posted=None, score=99), job(8, copies=[{"id": "old", "ref": "1"}])]
        data, seen, on = {"updated": at(1), "jobs": jobs}, {**{j["id"]: j["firstSeen"] for j in jobs}, "old": at(-100)}, {"on": True, "since": at(-1)}
        pick = lambda switch, sent: [j["id"] for j in alerts.worth_sending(data, seen, switch, sent)]
        self.assertEqual(pick(on, {}), ["id7", "id1"])
        self.assertEqual(pick(on, {"until": at(1)}), [])  # already emailed
        self.assertEqual(pick({}, {"until": at(0)}), ["id7", "id1"])
        subject, text, html = alerts.write_email([job(1, title="Dev <b>\nBcc: x")], "https://me.io/app/")
        self.assertNotIn("\n", subject)
        self.assertIn("Dev &lt;b&gt;", html)
        self.assertIn("https://me.io/app/#job-id1", text)

    def test_alert_switch_and_failures(self):
        secrets = {"SITE_EMAIL": EMAIL, "SITE_CODE": CODE, "ALERT_APP_PASSWORD": "abcd efgh", "ALERT_FROM": "", "SITE_URL": "http://me.io/app"}
        job = self.job(1, fit="strong", visa="yes", language="", score=90, posted=NOW.isoformat(), firstSeen=NOW.isoformat(), salary="", cv="Python", apply="https://x.io")
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(pipeline, "ROOT", Path(folder)), mock.patch.dict("os.environ", secrets), \
                mock.patch.object(alerts.smtplib, "SMTP_SSL") as gmail, mock.patch("builtins.print") as log:
            root, server = Path(folder), gmail.return_value.__enter__.return_value
            server.login.side_effect = alerts.smtplib.SMTPAuthenticationError(535, b"secret detail")
            self.assertEqual(pipeline.main(NOW - timedelta(hours=1), ["--alerts", "on"]), 1)
            self.assertFalse((root / "state/alerts.json").exists())  # stays off until a test email works
            server.login.side_effect = None
            self.assertEqual(pipeline.main(NOW - timedelta(hours=1), ["--alerts", "on"]), 0)
            server.login.assert_called_with(EMAIL, "abcdefgh")
            pipeline.write_locked(root / "site/data/jobs.bin", {"updated": NOW.isoformat(), "jobs": [job]}, EMAIL, CODE, "x")
            server.send_message.side_effect = alerts.smtplib.SMTPServerDisconnected("down")
            self.assertEqual(pipeline.main(NOW, ["--email-matches"]), 1)
            server.send_message.side_effect = None
            server.send_message.reset_mock()
            self.assertEqual([pipeline.main(NOW, ["--email-matches"]) for _ in range(2)], [0, 0])
            self.assertEqual(server.send_message.call_count, 1)
            self.assertEqual(pipeline.main(NOW, ["--alerts", "off"]), 0)
            (root / "state/alerts_sent.json").unlink()
            self.assertEqual(pipeline.main(NOW, ["--email-matches"]), 0)
            self.assertEqual(server.send_message.call_count, 1)  # paused
            (root / "state/alerts.json").unlink()
            with mock.patch.dict("os.environ", {"ALERT_APP_PASSWORD": ""}):
                self.assertEqual(pipeline.main(NOW, ["--email-matches"]), 0)  # not set up: no email and no failed run
            self.assertEqual([pipeline.main(NOW, ["--email-matches"]) for _ in range(2)], [0, 0])
            self.assertEqual(server.send_message.call_count, 2)  # starts by itself, and says so once
            self.assertEqual(server.send_message.call_args.args[0]["To"], EMAIL)
            shown = str(log.call_args_list)
            for private in ("Python Engineer", "Acme", EMAIL, "secret detail"):
                self.assertNotIn(private, shown)

    def test_fit_is_about_the_work_and_not_the_benefits(self):
        python = "We build Python services with SQL. You write Python every day and review Python code. "
        label = "Insurance or actuarial"
        perks = "Comprehensive benefits including health insurance, dental, enhanced maternity leave and pension where applicable."
        self.assertNotIn(label, assess("Software Engineer", python + perks)["good"])
        for work in ("You build our life insurance pricing platform.", "Model annuity and pension risk for a large insurer."):
            self.assertIn(label, assess("Software Engineer", python + work + " " * 400 + perks)["good"])

    def test_fit_follows_the_required_skills(self):
        def score(title, *lines):
            return assess(title, "\n".join(lines))
        product = score("Product Engineer", "Build front ends, APIs and agents in TypeScript and Python", "You might be a fit if you", "Write strong TypeScript (React or similar) and Python",
                        "Like owning a feature from idea to production", "Nice to have", "Data engineering with PySpark or SQL", "What we offer", "Private healthcare", "Pension scheme", "Hybrid office, visa sponsorship available")
        self.assertEqual(product["fit"], "good")
        self.assertNotIn("Insurance or actuarial", product["good"])
        self.assertIn("Nice to have: Spark or Databricks", product["watch"])
        self.assertEqual(score("Senior Python Developer", "Pricing services for insurers", "Requirements", "Python, FastAPI, SQL, Pandas", "Docker, CI/CD and AWS", "Nice to have", "Kubernetes")["fit"], "strong")
        java = score("Software Engineer", "Requirements", "Strong Java and Spring Boot, Kafka, Kubernetes", "Nice to have", "Python for scripting")
        self.assertEqual((java["fit"], "Python is only a nice-to-have" in java["watch"]), ("stretch", True))
        self.assertEqual(score("Software Engineer", "Requirements", "Go, Terraform and Kubernetes operators", "Some Python")["fit"], "stretch")
        either = score("Software Engineer", "Requirements", "One major language: Go, Python and/or Java", "SQL, AWS, Docker, CI/CD, microservices")
        self.assertEqual([w for w in either["watch"] if "Java" in w or "Go" in w], [])

    def test_embedded_jobs_are_a_poor_fit(self):
        advert = ("Bring up software on NVIDIA Drive and Qualcomm SoCs. Strong C/C++, Bash, and Python. Yocto, bootloaders, device trees, QNX and Adaptive AUTOSAR. "
                  "CAN, Ethernet, SPI, I2C. HIL and CI/CD automation. Docker. Visa sponsorship provided.")
        result = assess("Application Software Engineer", advert)
        self.assertEqual(result["fit"], "stretch")
        self.assertIn("Embedded or vehicle hardware work", result["watch"])
        finance = assess("Python Engineer", "Python and pandas pricing services for autonomous vehicle insurance. Visa sponsorship provided.")
        self.assertNotIn("Embedded or vehicle hardware work", finance["watch"])

    def test_sync_key_is_only_written_inside_the_locked_file(self):
        secret = "github_pat_SECRETKEY"
        board = {"jobs": [{"id": 1, "title": "Python Engineer", "location": {"name": "London"}, "first_published": day(1), "content": JD, "absolute_url": "https://x.io/1"}]}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pipeline.write_json(root / "config/settings.json", SETTINGS)
            pipeline.write_json(root / "config/companies.json", [{"name": "A", "system": "greenhouse", "id": "a"}])
            secrets = {"SITE_EMAIL": EMAIL, "SITE_CODE": CODE, "SYNC_TOKEN": secret, "GITHUB_REPOSITORY": "me/app", "SYNC_REPO": ""}
            with mock.patch.object(pipeline, "ROOT", root), mock.patch("builtins.print") as log, mock.patch.object(sources, "fetch_json", fake([("/a/", board)])), mock.patch.dict("os.environ", secrets):
                self.assertEqual(pipeline.main(NOW), 0)
            self.assertEqual(unseal((root / "site/data/jobs.bin").read_bytes(), EMAIL, CODE)["sync"], {"token": secret, "repo": "me/vethuku-data"})
            self.assertNotIn(secret, str(log.call_args_list))
            for path in root.rglob("*"):
                if path.is_file():
                    self.assertNotIn(secret.encode(), path.read_bytes())
        with mock.patch.dict("os.environ", {"SYNC_TOKEN": "", "GITHUB_REPOSITORY": "me/app"}):
            self.assertIsNone(pipeline.sync_setup())

    def test_a_check_runs_once_for_each_planned_time(self):
        at = lambda text: datetime.fromisoformat(f"2027-01-01T{text}:00+00:00")
        self.assertTrue(due.is_due("2027-01-01T03:59:56Z", at("05:43")))  # the 05:23 start was missed
        self.assertTrue(due.is_due("2027-01-01T03:59:56Z", at("09:29")))
        self.assertFalse(due.is_due("2027-01-01T05:44:00Z", at("06:03")))
        self.assertFalse(due.is_due("2027-01-01T08:30:00Z", at("11:03")))
        self.assertTrue(due.is_due("2027-01-01T08:30:00Z", at("11:23")))
        self.assertFalse(due.is_due("2026-12-31T20:40:00Z", at("05:03")))
        self.assertTrue(due.is_due("", at("05:03")))

    def test_job_board_dates_come_from_the_employer(self):
        listed = parse_date("2026-12-31T21:32:43+00:00")
        advert = lambda company, title, place="Amsterdam": {"company": company, "title": title, "places": [place], "posted": listed, "apply": "https://board/1"}
        xml = b"<workzag-jobs><position><id>7</id><office>Amsterdam</office><name>Medior Software Engineer (m/f/d)</name><createdAt>2026-12-11T15:34:02+00:00</createdAt></position></workzag-jobs>"
        pages = {"https://spectral.jobs.personio.de/robots.txt": b"", "https://spectral.jobs.personio.de/xml": xml,
                 "https://closed.jobs.personio.de/robots.txt": b"User-agent: *\nDisallow: /", "https://closed.jobs.personio.de/xml": xml}
        board = {"jobs": [{"title": "Data Engineer", "location": {"name": place}, "first_published": when, "absolute_url": "https://g/1"}
                          for place, when in (("London, UK", "2026-10-22T10:00:00Z"), ("Berlin", "2026-11-01T10:00:00Z"), ("Berlin", "2026-12-01T10:00:00Z"))]}
        def get_bytes(url, timeout=0):
            if url not in pages:
                raise FetchError("404")
            return pages[url]
        def get_json(url, **_):
            if "/mozilla/" not in url:
                raise FetchError("404")
            return board
        with mock.patch.object(dates, "fetch_bytes", get_bytes), mock.patch.object(dates, "fetch_json", get_json):
            found = dates.add_real_dates([advert("Spectral B.V.", "Medior Software Engineer"), advert("Mozilla", "Data Engineer", "London"), advert("Mozilla", "Data Engineer", "Berlin"),
                                          advert("Closed", "Medior Software Engineer"), advert("Spectral", "Another Job")], parse_date)
        self.assertEqual([str(a["posted"])[:10] for a in found], ["2026-12-11", "2026-10-22", "2026-12-31", "2026-12-31", "2026-12-31"])
        self.assertEqual(found[0]["apply"], "https://spectral.jobs.personio.de/job/7")
        raw = {"ref": "1", "places": ["Amsterdam"], "html": JD, "url": "https://x.io/1", **found[0], "title": "Python Engineer"}
        feed = {"name": "Arbeitnow", "system": "arbeitnow"}
        self.assertFalse(pipeline.build_job(raw, feed, {}, NOW)["listed"])
        self.assertTrue(pipeline.build_job({**raw, "employer_date": False}, feed, {}, NOW)["listed"])

    def test_teamtailor(self):
        row = lambda n, title, city, country: f"<item><title>{title}</title><description>&lt;p&gt;We build services in Python.&lt;/p&gt;</description><pubDate>Sun, 20 Dec 2026 09:00:00 +0100</pubDate><link>https://nord.teamtailor.com/jobs/{n}-dev</link><tt:locations><tt:location><tt:name>HQ</tt:name><tt:city>{city}</tt:city><tt:country>{country}</tt:country></tt:location></tt:locations></item>"
        feed = f'<rss xmlns:tt="https://teamtailor.com/locations"><channel>{row(7, "Backend Developer", "Västerås", "Sweden")}{row(8, "Backend Developer", "Austin", "United States")}</channel></rss>'.encode()
        with mock.patch.object(dates, "fetch_bytes", lambda url, timeout=0: b"" if url.endswith("robots.txt") else feed):
            company = {"name": "Nord", "system": "teamtailor", "id": "nord"}
            jobs = [pipeline.build_job(raw, company, {}, NOW) for raw in sources.teamtailor(company, OPTIONS)]
        self.assertEqual([(job["ref"], job["countries"], job["location"], job["posted"][:10], job["url"]) for job in jobs], [("7-dev", ["SE"], "Västerås, Sweden", "2026-12-20", "https://nord.teamtailor.com/jobs/7-dev")])

    def test_employers_are_found_by_name(self):
        from collector import finder
        position = lambda n, name, office, text: f"<position><id>{n}</id><office>{office}</office><name>{name}</name><jobDescriptions><jobDescription><name>Role</name><value><![CDATA[{text}]]></value></jobDescription></jobDescriptions><createdAt>2026-12-20T09:00:00+00:00</createdAt></position>"
        feed = lambda *rows: f"<workzag-jobs>{''.join(rows)}</workzag-jobs>".encode()
        german, english = "<p>Du entwickelst mit Python und SQL.</p>", "<p>You build services in Python and SQL.</p>"
        pages = {"https://solar.jobs.personio.de/xml": feed(position(1, "Data Engineer", "Aachen", german), position(2, "Python Developer", "Wien", german), position(3, "Werkstudent", "Berlin", german)),
                 "https://solar.jobs.personio.de/xml?language=en": feed(position(1, "Data Engineer", "Aachen", english)), "https://closed.jobs.personio.de/xml": feed(position(9, "Python Developer", "Berlin", english)),
                 "https://closed.jobs.personio.de/robots.txt": b"User-agent: *\nDisallow: /"}
        asked = []
        def get_bytes(url, timeout=0):
            asked.append(url)
            if url not in pages:
                raise FetchError("404")
            return pages[url]
        def get_json(url, **_):
            asked.append(url)
            raise FetchError("api: HTTP 404")
        company, known = {"name": "More employers", "system": "finder"}, {"Solar GmbH": None, "Solar": None, "Closed": None, "Nobody AG": None, "Hays Recruitment": None}
        with mock.patch.object(dates, "fetch_bytes", get_bytes), mock.patch.object(dates, "fetch_json", get_json), mock.patch.object(finder, "fetch_json", get_json):
            (jobs, health), = pipeline.check_all([company], {**SETTINGS, "parallel_sources": 1}, {}, NOW, known)
            self.assertEqual([(job["company"], job["title"], job["ref"], job["countries"], job["listed"]) for job in jobs], [("Solar GmbH", "Data Engineer", "solar/1", ["DE"], False), ("Solar GmbH", "Python Developer", "solar/2", ["AT"], False)])
            self.assertIn("You build services", jobs[0]["jd"])
            self.assertEqual(health["why"], "Reads 1 more career sites, found by company name.")
            self.assertEqual((known["Solar GmbH"]["id"], known["Nobody AG"], known["Hays Recruitment"]), ("solar", {"asked": NOW.date().isoformat()}, None))
            self.assertFalse(any("hays" in url for url in asked))
            asked.clear()
            pipeline.check_all([company], {**SETTINGS, "parallel_sources": 1}, {}, NOW + timedelta(days=1), known)
            self.assertFalse([url for url in asked if "nobody" in url])  # not asked again for a month

    def test_agency_adverts_are_left_out_of_open_feeds(self):
        raw = {"ref": "1", "company": "Hays Recruitment", "title": "Python Developer", "places": ["Berlin"], "posted": NOW, "html": JD, "url": "https://x.io/1"}
        self.assertIsNone(pipeline.build_job(raw, {"name": "Arbeitnow", "system": "arbeitnow"}, {}, NOW))

    def test_full_run_keeps_old_jobs_when_a_source_fails(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pipeline.write_json(root / "config/settings.json", SETTINGS)
            pipeline.write_json(root / "config/companies.json", [{"name": "A", "system": "greenhouse", "id": "a"}, {"name": "B", "system": "greenhouse", "id": "b"}])
            board = lambda i: {"jobs": [{"id": i, "title": f"Python Engineer {i}", "location": {"name": "London"}, "first_published": day(1), "content": JD, "absolute_url": f"https://x.io/{i}"}]}
            read = lambda: unseal((root / "site/data/jobs.bin").read_bytes(), EMAIL, CODE)
            with mock.patch.object(pipeline, "ROOT", root), mock.patch("builtins.print"):
                with mock.patch.dict("os.environ", {"SITE_EMAIL": "", "SITE_CODE": ""}):
                    self.assertEqual(pipeline.main(NOW), 1)
                    self.assertFalse((root / "site").exists())
            with mock.patch.object(pipeline, "ROOT", root), mock.patch("builtins.print"), \
                    mock.patch.dict("os.environ", {"SITE_EMAIL": EMAIL, "SITE_CODE": CODE}):
                with mock.patch.object(sources, "fetch_json", fake([("/a/", board(1)), ("/b/", board(2))])):
                    self.assertEqual(pipeline.main(NOW), 0)
                first = read()
                with mock.patch.object(sources, "fetch_json", fake([("/a/", board(1))])):
                    self.assertEqual(pipeline.main(NOW + timedelta(hours=3)), 0)
                second = read()
                with mock.patch.object(sources, "fetch_json", fake([])):
                    self.assertEqual(pipeline.main(NOW + timedelta(hours=6)), 1)
                self.assertEqual(read(), second)
            self.assertEqual(len(first["jobs"]), 2)
            self.assertEqual({j["id"]: j["firstSeen"] for j in first["jobs"]}, {j["id"]: j["firstSeen"] for j in second["jobs"]})
            self.assertEqual([s["ok"] for s in second["sources"]], [True, False])


class SameScoreInTheBrowser(unittest.TestCase):
    """site/js/fit.js scores jobs added by hand and must agree with collector/scoring.py."""

    ADVERTS = [
        ("Senior Python Engineer", "About the role\nYou will build pricing services in Python and FastAPI.\nRequirements\nStrong Python and SQL\nDocker, CI/CD and AWS\nNice to have\nKafka or Airflow\nWe offer visa sponsorship."),
        ("Backend Engineer (Go/Python)", "Responsibilities:\nBuild Go services. Work with Go, Python and/or Java.\nRequirements:\n10+ years of experience\nStrong Terraform and Kubernetes\nWe are unable to offer visa sponsorship."),
        ("Python Entwickler (m/w/d)", "Wir suchen für unser Team eine Person mit Python und SQL. Die Räder stehen nicht still, und der Code ist größer als du denkst. Fließend Deutsch ist ein Muss."),
        ("Data Engineer", "Benefits\nHealth insurance, pension, 25 holidays and a bonus.\nYou need\nPython, Spark and dbt.\nFluent German (C1) required"),
        ("Embedded Software Engineer", "Firmware for a microcontroller over I2C and SPI, with Yocto. Python for tests. Functional safety, ISO 26262. C++ C++ C++ C++"),
        ("バックエンドエンジニア", "Pythonを使ったバックエンド開発の経験がある方を募集しています。Python, AWS"),
        ("Staff ML Engineer", "PyTorch, MLOps, GPUs and computer vision. Python. Python. Python. SC clearance. The insurance underwriting team owns it end to end."),
        ("Java Developer", "Java and Spring Boot."),
        ("Développeur Python", "Vous rejoignez une équipe qui développe des services en Python pour les clients et vous travaillez avec nous."), ("Data Engineer", "Python. Fluent French required."), ("Dev", "Python. Strong attention to detail and polish. Polish (B2)"),
        ("Programista Python", "Szukamy osoby z doświadczeniem w Python, praca w zespole jest dla Ciebie oraz dla nas."), ("Μηχανικός", "Αναζητούμε μηχανικό λογισμικού με εμπειρία σε Python για την ομάδα μας"),
        ("Lead Data Engineer, Python", "Familiar with Kotlin is a plus. Work directly with traders. Python or Scala. You\u2019ll need: Snowflake; Postgres."),
    ]

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_agrees(self):
        from collector.scoring import assess, rules
        source = re.sub(r"(?m)^import .*$", "", (ROOT / "site/js/fit.js").read_text("utf-8"))
        script = source + "\nlet raw = ''; for await (const part of process.stdin) raw += part; const input = JSON.parse(raw); setRules(input.rules); console.log(JSON.stringify(input.adverts.map(([title, text]) => assess(title, text))));"
        out = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps({"rules": rules(), "adverts": self.ADVERTS}), capture_output=True, text=True, encoding="utf-8", check=True).stdout
        for (title, text), got in zip(self.ADVERTS, json.loads(out)):
            self.assertEqual(got, assess(title, text), title)

if __name__ == "__main__":
    unittest.main()


class DailyPage(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_every_item_is_complete_and_changes_daily(self):
        script = f'import * as bank from {json.dumps((ROOT / "site/js/daily-bank.js").as_uri())}; console.log(JSON.stringify(bank));'
        bank = json.loads(subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
        fields = {"QUOTES": ("text", "by"), "GAMES": ("title", "idea", "use", "today"), "TECHNICAL": ("title", "problem", "solution"), "BEHAVIOURAL": ("title", "problem", "solution"), "DESIGN": ("title", "problem", "solution")}
        for name, wanted in fields.items():
            self.assertGreater(len(bank[name]), 14, name)
            self.assertEqual(len({item[wanted[0]] for item in bank[name]}), len(bank[name]), f"{name} has a repeat")
            for item in bank[name]:
                self.assertTrue(all(item.get(field, "").strip() for field in wanted), item)
                self.assertEqual(sum(text.count("~~~") for text in item.values()) % 2, 0, item)
