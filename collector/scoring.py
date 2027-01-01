"""Part 4: decide whether an advert is relevant, and how well it fits."""
from __future__ import annotations

import re

I = re.I

# ---- 4a. Title gate -------------------------------------------------------
ROLE = re.compile(r"python|engineer|developer|programmer|quant|\bswe\b|software|backend|back-end|"
                  r"actuarial (system|transformation|technolog|data|model)|process improvement actuary|model implementation|"
                  r"entwickler|ingenieur|analytics lead", I)
TITLE_BLOCK = re.compile(
    r"\bintern(ship)?\b|graduate|\bjunior\b|\bjr\b|apprentice|trainee|werkstudent|working student|student|praktik|placement|"
    r"\bph\.?d\b|new grad|campus|early career|summer|"
    r"(engineering|development|delivery|product|project|program(me)?|account|people|data engineering) manager|head of|"
    r"director|scrum|recruit|talent|sales|pre-?sales|solutions? (engineer|architect|consultant)|customer|support engineer|"
    r"field|forward deployed|partner engineer|"
    r"front-?\s?end|\bios\b|android|mobile|react native|flutter|embedded|firmware|hardware|fpga|asic|silicon|electrical|mechanical|"
    r"manufactur|automotive|robotic|kernel|compiler|"
    r"dev\s?ops|\bsre\b|site reliability|infrastructure|network|system(s)? (admin|engineer)|cloud (engineer|ops|security)|"
    r"security|cyber|penetration|\bqa\b|quality|\btest(er|ing)?\b|sdet|salesforce|\bsap\b|servicenow|mainframe|cobol|"
    r"database admin|\bdba\b|game|gameplay|unity|unreal|wordpress|power platform|business analyst|product owner|designer|"
    r"research scientist|counsel|marketing|building|civil|process engineer", I)
OTHER_LANGUAGE = {
    "Java": r"\bjava\b(?!\s*script)", "C#/.NET": r"c#|\.net\b|dotnet|c sharp", "C++": r"c\+\+", "Go": r"\bgolang\b|\bgo\b(?=\s*(,|/|\)|developer|engineer|lang))",
    "Rust": r"\brust\b", "Scala": r"\bscala\b", "Kotlin": r"\bkotlin\b", "Ruby": r"\bruby\b|\brails\b", "PHP": r"\bphp\b|laravel",
    "TypeScript": r"typescript|node\.?js", "Elixir": r"\belixir\b", "OCaml": r"\bocaml\b",
}
_LANGUAGE_RE = {name: re.compile(pattern, I) for name, pattern in OTHER_LANGUAGE.items()}
PYTHON = re.compile(r"\bpython\b|\bpython3\b", I)


def title_matches(title):
    """Cheap first check, run before the full advert is downloaded."""
    if not ROLE.search(title) or TITLE_BLOCK.search(title):
        return False
    if PYTHON.search(title):
        return True
    return not any(pattern.search(title) for pattern in _LANGUAGE_RE.values())


STUDENT = re.compile(r"\bintern(ship)?s?\b|\bapprentice|\btrainee|werkstudent|working student|\bstudent|praktik(um|ant)|industrial placement|\bph\.?d\b|new grad|graduate (program|scheme)|summer (analyst|associate)", I)
_OUTSIDE = re.compile(rf"^(?!.*(?:{ROLE.pattern}))|(?:{TITLE_BLOCK.pattern})", I)


def worth_reading(title):
    """Any job can mention Python, so only student jobs are left out by title. assess() then drops adverts without the word."""
    return not STUDENT.search(title)


# ---- 4b. Visa and language checks ----------------------------------------
_NO_VISA = re.compile(
    r"(unable|not able|cannot|can ?not|can't|can’t|(do|does|will|is|are) not|won't|won’t|don't|don’t|\bno\b|not (currently )?(offer|provid)\w*)"
    r"[^.\n]{0,70}\b(sponsor\w*|visas?|work permits?)\b|"
    r"without (the need for |requiring |needing )?(\w+ ){0,3}(visa )?sponsorship|"
    r"\b(sponsorship|visa support) (is |are )?(not|unavailable)|"
    r"(existing|unrestricted|already have|must have (the )?full)[^.\n]{0,40}right to work", I)
_YES_VISA = re.compile(
    r"(visa|work permit|immigration)[^.\n]{0,40}\b(sponsor\w*|support|assist\w*|provided|help)\b|"
    r"\bsponsor\w*[^.\n]{0,40}\b(visas?|work permits?|skilled worker)\b|"
    r"\b(offer|provide|can|able to|open to|happy to)\b[^.\n]{0,25}\bsponsor(ship)?\b", I)


def visa_status(text):
    """'yes', 'no', or 'unknown', from what the advert itself says."""
    if _NO_VISA.search(text):
        return "no"
    return "yes" if _YES_VISA.search(text) else "unknown"


# How each language is named in an advert, how to recognise a text written in it, and how common those words must be.
TONGUES = [
    ("German", r"german|deutsch\w*", r"und|der|die|das|wir|mit|für|eine[nr]?|ist|oder|dein[e]?|bei", .09),
    ("Japanese", r"japanese", None, 0),
    ("Dutch", r"dutch|nederlands\w*", r"het|een|wij|jij|jouw|voor|zijn|naar|niet|ook", .09),
    ("French", r"french|français\w*", r"les|des|vous|nous|et|pour|une|dans|avec|sur|est|votre|notre|du|au", .09),
    ("Spanish", r"spanish|español\w*", r"los|las|para|una|con|por|que|el|del|nuestro|en|tu|sus|experiencia", .09),
    ("Italian", r"italian\w?", r"il|che|una|con|di|sono|della|nostro|nel|gli|sei|dei|alla|esperienza", .07),
    ("Portuguese", r"portuguese|português", r"para|uma|em|você|nossa|nosso|não|dos|são|mais|experiência|com|que", .07),
    ("Polish", r"(?<!and )(?<!to )(?<!of )polish|polski\w*", r"w|z|na|się|oraz|dla|jest|nie|od|lub|ze|pracy|praca|twoje", .06),
    ("Swedish", r"swedish|svensk\w*", r"och|att|som|är|för|av|till|på|ett|vi|du|med|hos", .09),
    ("Danish", r"danish|dansk\w*", r"og|af|til|er|på|det|vi|du|med|som|et|hos", .09),
    ("Norwegian", r"norwegian|norsk\w*", r"og|av|til|er|på|det|vi|du|med|som|et|å|hos", .09),
    ("Finnish", r"finnish|suomen", r"ja|ei|että|sekä|tai|ovat|meillä|sinulla|kanssa|olet|myös", .05),
    ("Czech", r"czech|čeština|češtin\w*", r"se|je|že|pro|nebo|jsme|máme|ve|nás|jako|při|na|práce", .06),
    ("Hungarian", r"hungarian|magyar\w*", r"és|az|egy|hogy|nem|vagy|van|ez|meg|amely", .07),
    ("Romanian", r"romanian|româna", r"și|în|pentru|cu|sunt|este|din|sau|echipa|noastră", .06),
]
_LOCAL = "(" + "|".join(name for _, name, _, _ in TONGUES) + ")"
_LOCAL_NEEDED = re.compile(
    rf"(fluen\w+|native|business[- ]level|proficien\w+|verhandlungssicher\w*|fließend\w*|sehr gute|courant|excellent|strong|very good|\b[BC][12]\b|\bN[12]\b)"
    rf"[^.;\n]{{0,30}}\b{_LOCAL}\b|\b{_LOCAL}\b[^.;\n]{{0,25}}(\b[BC][12]\b|\bN[12]\b|required|fluen\w+|is a must|native|business level)", I)
_OPTIONAL = re.compile(r"\bplus\b|advantage|nice to have|not (required|necessary|needed)|no \w+ (needed|required|skills)|beneficial|"
                       r"bonus|preferred|desirable|optional|von vorteil|would be|or english|willing", I)
_TONGUE_RE = [(name, re.compile(rf"\b({named})\b", I), re.compile(rf"\b({words})\b", I) if words else None, share) for name, named, words, share in TONGUES]
# Scripts that name their language by themselves: (language, characters)
SCRIPTS = [("Japanese", r"[\u3040-\u30ff\u4e00-\u9fff]"), ("Greek", r"[\u0370-\u03ff]"), ("Bulgarian", r"[\u0400-\u04ff]")]


def local_language(text):
    """Name of a local language the advert seems to require, or None."""
    for name, letters in SCRIPTS:
        if len(re.findall(letters, text)) > len(text) * 0.2:
            return name
    words, best, top = max(1, len(text.split())), None, 0
    for name, _, pattern, share in _TONGUE_RE:
        found = len(pattern.findall(text)) / words if pattern else 0
        if found > share and found > top:
            best, top = name, found
    if best:
        return best
    for line in re.split(r"[.\n;]", text):
        match = _LOCAL_NEEDED.search(line)
        if match and not _OPTIONAL.search(line):
            return next((name for name, named, _, _ in _TONGUE_RE if named.search(match.group(0))), None)
    return None


# ---- 4c. Fit score --------------------------------------------------------
# The score is mostly one question: of the tools this advert names, how many do you have?
# The number is how much naming that tool counts towards a match, from 0 to 1. Change it as your skills grow.
STRONG, GOOD = 80, 60
SKILLS = [(name, have, re.compile(pattern, I)) for name, have, pattern in [
    ("Python", 1, r"\bpython ?3?\b"), ("SQL", 1, r"\bsql\b|postgres\w*|\bmysql\b|\boracle\b"), ("Snowflake", 1, r"snowflake"), ("Pandas or NumPy", 1, r"pandas|numpy|polars"),
    ("Python web APIs", 1, r"fast\s?api|flask|django"), ("APIs or microservices", 1, r"micro-?\s?services?|\brest(ful)?\b|\bapis?\b|event-driven"),
    ("AWS or Azure", 1, r"\baws\b|\bazure\b|cloud (provider|platform|native|technolog|service)\w*"), ("Docker", 1, r"docker|containeri[sz]"), ("CI/CD", 1, r"ci\s?/\s?cd|continuous (integration|delivery)|jenkins|github actions"),
    ("Automated testing", 1, r"unit test\w*|automated test\w*|\btdd\b|\bbdd\b|test-driven|pytest"), ("Redis", 1, r"\bredis\b"), ("Streamlit or Plotly", 1, r"streamlit|plotly"),
    ("ETL or data pipelines", 1, r"\betl\b|\belt\b|data (pipeline|transformation|integration|quality|model)\w*"), ("AI coding tools", 1, r"copilot|claude code|\bcursor\b|ai[- ](assisted|coding)"),
    ("TypeScript or React", .5, r"typescript|\breact(\.?js)?\b"), ("JavaScript", .5, r"javascript|node\.?js"), ("LLM features", .4, r"\bllms?\b|generative ai|gen ?ai\b|openai|prompt engineering"), ("Machine learning", .4, r"machine learning|scikit|sklearn|data science"),
    ("AI agents", .2, r"agentic|ai agents?|langchain|langgraph|\brag\b|vector (database|store|search)|\bmcp\b"), ("NoSQL", .5, r"nosql|mongo\w*|dynamo\w*|cassandra"), ("Java", .2, r"\bjava\b(?!\s*script)|spring boot|\bspring\b(?= (framework|batch|mvc))"),
    ("Kubernetes", 0, r"kubernetes|\bk8s\b|\beks\b|\baks\b|\bhelm\b"), ("Terraform", 0, r"terraform|infrastructure[- ]as[- ]code|\biac\b"), ("Spark or Databricks", 0, r"\bspark\b|pyspark|databricks|delta lake|hadoop|iceberg"),
    ("Kafka", 0, r"\bkafka\b|flink"), ("Airflow or dbt", 0, r"airflow|\bdbt\b|dagster|prefect"), ("Google Cloud", 0, r"\bgcp\b|google cloud|bigquery"), ("Deep learning", 0, r"pytorch|tensorflow|\bjax\b|keras|hugging ?face|fine-?tun\w*|computer vision|reinforcement learning"),
    ("Palantir Foundry", 0, r"foundry|palantir"), ("C++", 0, r"c\+\+"), ("C#/.NET", 0, r"c#|\.net\b|dotnet"), ("Go", 0, r"\bgolang\b|\bgo\b(?=\s*(,|/|\)|developer|engineer|lang|\())|(?<=\bin )Go\b(?! to)"),
    ("Rust", 0, r"\brust\b"), ("Scala", 0, r"\bscala\b"), ("Kotlin", 0, r"\bkotlin\b"), ("Ruby", 0, r"\bruby\b|\brails\b"), ("PHP", 0, r"\bphp\b|laravel"), ("Elasticsearch", 0, r"elastic\s?search|opensearch"),
    ("Monitoring tools", .3, r"grafana|prometheus|datadog|opentelemetry|open telemetry|splunk"), ("Test frameworks", 0, r"selenium|playwright|cypress"), ("Linux systems", .3, r"\blinux\b"),
]]
LANGUAGES = {"Python", "TypeScript or React", "JavaScript", "Java", "C++", "C#/.NET", "Go", "Rust", "Scala", "Kotlin", "Ruby", "PHP"}
SHOWN = 6  # how many to list on the card for each side

# An advert is read in parts, because the same word means less in "About us" than under "Requirements".
_PARTS = [(part, re.compile(rf"^\W*({words})", I)) for part, words in [
    ("optional", r"nice[- ]to[- ]have|preferred|desirable|desired|bonus|good to have|great to have|it would be (nice|great)|would be (a plus|nice)|extra points|advantageous|von vorteil"),
    ("background", r"about (us|the company|[A-Z][\w.]+$)|who we are|our (company|mission|story|values|culture)|why (join|engineers|us|work)|what (we offer|you.ll get)|benefits|perks|we offer|how we (hire|work)|equal opportunit|job (identification|category)|business unit"),
    ("required", r"(key |job |main |core |basic |minimum )?(requirement|qualification|skills|experience\b)|required|minimum|essential|must[- ]have|you (might|have|bring|are|should|will have)|who you are|what (you.ll (need|bring)|you (need|bring)|we.re looking for)|we.re looking for|your (profile|skills|experience)|dein profil|anforderungen"),
    ("duties", r"what you.?(ll| will)? (do|be|work)|(key |job |main |core |your )?(responsibilit|duties|tasks)|the role|about (the|this) (role|job|team)|your (role|task|day|impact)|you.ll|you will|job description|deine aufgaben|day[- ]to[- ]day"),
]]
_SOFT = re.compile(r"\bplus\b|advantage|nice to have|familiar|exposure|awareness|working knowledge|basic (knowledge|understanding)|ideally|preferabl|preferred|desirable|bonus|beneficial|interest in|willing", I)
_EITHER = re.compile(r"\bor\b|and/or|one or more|such as|e\.g\.|similar|equivalent|at least one|any of", I)
SOFT = .35  # a nice-to-have counts about a third as much as a requirement

# Words that surround "health insurance" and "pension" when they are staff benefits and not the job.
_BENEFITS = re.compile(r"benefits|perks|holidays?\b|vacation|days off|annual leave|sick (leave|pay)|parental|maternity|paternity|dental|medical|bonus|salary|assistance program|"
                       r"well-?being|\bgym\b|contribut\w+|401\s?\(?k|cycle|birthday|relocation|childcare|healthcare|stock option|\bequity\b|hybrid|sponsorship", I)
INSURANCE = "Insurance or actuarial"
DOMAIN = [(points, label, re.compile(pattern, I)) for points, label, pattern in [
    (8, INSURANCE, r"insur(ance|er|tech)|actuar|underwrit|annuit|pension"),
    (8, "Risk, pricing or trading data", r"\brisk\b.{0,40}(model|engine|platform|analytic|system|calculat)|pricing|reconcil|valuation|derivativ|market data|trade lifecycle|\bp&l\b|\bpnl\b|portfolio analytics|regulatory report|quantitative"),
    (4, "Automation or internal tools", r"internal tool|automat(e|ing) |process automation|self-service|modernis|moderniz"),
    (4, "Owning features end to end", r"end[- ]to[- ]end|idea to production|own what you (ship|build)|ownership of"),
]]
# Three or more signs mean the job itself is in another field, even when it also asks for Python.
OTHER_FIELDS = [(label, points, [re.compile(pattern, I) for pattern in patterns]) for label, points, patterns in [
    ("Embedded or vehicle hardware work", 45, (
        r"\bembedded (software|systems?|linux|platform|development|c\b|engineer)", r"firmware", r"autosar", r"\bqnx\b|\brtos\b|real-time operating", r"yocto|device trees?|bootloader|board support|\bbsps?\b",
        r"\bi2c\b|\bspi\b|\bcan (bus|fd)\b|\bcan, (ethernet|lin|spi)|flexray", r"microcontroller|\bsocs?\b(?! (2|ii|analyst|type))", r"\bhil\b|hardware[- ]in[- ]the[- ]loop", r"iso 26262|functional safety",
        r"\bfpga\b|verilog|vhdl|\bvlsi\b", r"\badas\b|autonomous (driving|vehicle)|sensor fusion|lidar", r"oscilloscope|hardware debug|jtag", r"\bplcs?\b|\bscada\b", r"\bros ?2\b|robotics")),
    ("Machine learning specialist work", 25, (
        r"pytorch|tensorflow|\bjax\b|keras", r"computer vision|speech|reinforcement learning|recommend(er|ation) system", r"\bvllm\b|tensorrt|quanti[sz]ation|\bgpus?\b", r"train(ing)? (and \w+ )?(models|neural|ml)|model training|retraining",
        r"mlops|\bmlflow\b|sagemaker|vertex ai|feature store", r"publications|neurips|\bphd\b", r"fine-?tun\w*|embeddings|vector (database|store|search)", r"deep learning|neural network")),
]]
_DESK = re.compile(r"trading desk|desk quant|work(ing)? directly with traders|front[- ]office (experience|background)|experience (in|with|on) (the )?front[- ]office", I)
_BUILDS_INFRA = re.compile(r"(build|develop|own|manag|operat|design|maintain)\w*[^.\n]{0,40}(kubernetes|terraform)[^.\n]{0,30}(operators?|modules?|platform|clusters?)|site reliability|strong terraform|kubernetes operators?", I)
_YEARS = re.compile(r"\b(1[0-9])\s*\+?\s*(?:or more )?years?[^.\n]{0,40}(experience|engineering|development)", I)
_CLEARANCE = re.compile(r"\b(sc|dv|security) clear(ed|ance)\b", I)
_SENIOR = re.compile(r"\b(principal|distinguished|staff|senior lead|sr\.? lead|snr\.? lead)\b", I)
FLAGS = [(10, "Trading-desk background", _DESK, "text"), (15, "Running infrastructure is part of the job", _BUILDS_INFRA, "text"), (8, "Asks for 10+ years", _YEARS, "text"),
         (30, "Security clearance", _CLEARANCE, "text"), (8, "Very senior title", _SENIOR, "title"), (25, "Job title is outside your usual roles", _OUTSIDE, "title")]


def about_the_work(pattern, text):
    """True when the words appear somewhere other than a list of staff benefits."""
    for match in pattern.finditer(text):
        around = text[max(0, match.start() - 160):match.end() + 160]
        if len({word.group(0).lower() for word in _BENEFITS.finditer(around)}) < 2:
            return True
    return False


def named_skills(title, text):
    """Every tool the advert names, with how firmly it asks: 1 for a requirement, less for a nice-to-have."""
    named, part = {}, "duties"
    for line in [title, *re.split(r"\n|(?<=[.;])\s+(?=[A-Z])", text)]:
        if line is not title and len(line) < 90:
            part = next((name for name, heading in _PARTS if heading.search(line)), part)
        here = [(name, have) for name, have, pattern in SKILLS if pattern.search(line)]
        if len(here) > 1 and _EITHER.search(line):  # "Go, Python and/or Java": having one is enough
            best = max((have for name, have in here if name in LANGUAGES), default=0)
            here = [(name, have) for name, have in here if name not in LANGUAGES or have >= best]
        where = "title" if line is title else "optional" if part != "background" and _SOFT.search(line) else part
        for name, _ in here:
            named.setdefault(name, set()).add(where)
    asked = {}
    for name, places in named.items():
        firm = places & {"title", "required"} or ("duties" in places and "optional" not in places)
        asked[name] = 1 if firm else SOFT
    return asked


def assess(title, text):
    """Return score details, or None when the advert never mentions Python."""
    python_hits = len(PYTHON.findall(title + "\n" + text))
    if not python_hits:
        return None
    in_title, everything = bool(PYTHON.search(title)), title + "\n" + text
    have, asked = {name: amount for name, amount, _ in SKILLS}, named_skills(title, text)
    held = sum(weight * have[name] for name, weight in asked.items())
    # Two invisible half-matches keep an advert that names only one or two tools near the middle.
    match = (held + 1) / (sum(asked.values()) + 2)
    score = 10 + 70 * match + (12 if in_title else 6 if python_hits >= 3 else 0)
    firm = sorted(asked, key=lambda name: -asked[name])
    good = [name for name in firm if have[name] >= 1]
    watch = [f"{'Asks for' if asked[name] == 1 else 'Nice to have:'} {name}" + (" (you have some)" if have[name] >= .4 else "") for name in firm if have[name] < 1]
    extra, warn = [], []

    for points, label, pattern in DOMAIN:
        if about_the_work(pattern, text) if label == INSURANCE else pattern.search(text):
            score += points
            extra.append(label)
    if asked.get("Python", 0) < 1:
        score -= 20
        warn.append("Python is only a nice-to-have")
    elif python_hits == 1:
        score -= 6
        warn.append("Python is mentioned only once")
    for label, points, signs in OTHER_FIELDS:
        if sum(bool(sign.search(everything)) for sign in signs) >= 3:
            score -= points
            warn.append(label)
    counts = {name: len(pattern.findall(everything)) for name, pattern in _LANGUAGE_RE.items()}
    rival = max(counts, key=counts.get)
    if counts[rival] > python_hits + 1 and not in_title:
        score -= 20
        warn.append(f"{rival} looks like the main language")
    else:
        other = min((match.start() for pattern in _LANGUAGE_RE.values() if (match := pattern.search(title))), default=None)
        if other is not None:  # the language named first is usually the real one
            first = not in_title or other < PYTHON.search(title).start()
            score -= 18 if first else 10
            warn.append("Another language comes first" if first else "Shared with another language")
    for points, label, pattern, where in FLAGS:
        if pattern.search(title if where == "title" else text):
            score -= points
            warn.append(label)

    visa, language = visa_status(text), local_language(text)
    if visa == "yes" and score >= GOOD:  # a welcome extra, but it can't turn a poor match into a good one
        score += 5
    elif visa == "no":
        score -= 30
    if language:
        score -= 35
        warn.append(f"Needs {language}")

    score = round(max(0, min(100, score)))
    return {
        "score": score,
        "fit": "strong" if score >= STRONG else "good" if score >= GOOD else "stretch",
        "good": (extra + good)[:SHOWN + 2], "watch": warn + watch[:SHOWN], "visa": visa, "language": language, "cv": suggested_cv(title),
    }


CV = [("Data", re.compile(r"\bdata\b|\betl\b|analytics|pipeline|reporting", I), re.compile(r"software", I)),
      ("Lead", re.compile(r"\blead\b|principal|staff|\bvp\b|vice president|architect", I), None)]
CV_OTHER = "Python (individual contributor)"


def suggested_cv(title):
    return next((name for name, wanted, unwanted in CV if wanted.search(title) and not (unwanted and unwanted.search(title))), CV_OTHER)


def rules():
    """The same rules for the browser (site/js/fit.js), which scores jobs you add by hand."""
    return {
        "strongAt": STRONG, "goodAt": GOOD, "soft": SOFT, "shown": SHOWN, "insurance": INSURANCE, "cvOther": CV_OTHER, "python": PYTHON.pattern, "languages": sorted(LANGUAGES),
        "skills": [[name, have, pattern.pattern] for name, have, pattern in SKILLS], "parts": [[name, pattern.pattern] for name, pattern in _PARTS], "softWords": _SOFT.pattern, "either": _EITHER.pattern, "benefits": _BENEFITS.pattern,
        "domain": [[points, label, pattern.pattern] for points, label, pattern in DOMAIN], "fields": [[label, points, [sign.pattern for sign in signs]] for label, points, signs in OTHER_FIELDS],
        "other": [[name, pattern.pattern] for name, pattern in _LANGUAGE_RE.items()], "flags": [[points, label, pattern.pattern, where] for points, label, pattern, where in FLAGS],
        "noVisa": _NO_VISA.pattern, "yesVisa": _YES_VISA.pattern, "tongues": [[name, named.pattern, words.pattern if words else None, share] for name, named, words, share in _TONGUE_RE], "scripts": SCRIPTS, "localNeeded": _LOCAL_NEEDED.pattern, "optional": _OPTIONAL.pattern,
        "cv": [[name, wanted.pattern, unwanted.pattern if unwanted else None] for name, wanted, unwanted in CV],
    }
