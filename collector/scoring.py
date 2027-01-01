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


_LOCAL = r"(german|deutsch\w*|japanese|dutch|nederlands\w*)"
_LOCAL_NEEDED = re.compile(
    rf"(fluen\w+|native|business[- ]level|proficien\w+|verhandlungssicher\w*|fließend\w*|sehr gute|excellent|strong|very good|\b[BC][12]\b|\bN[12]\b)"
    rf"[^.;\n]{{0,30}}\b{_LOCAL}\b|\b{_LOCAL}\b[^.;\n]{{0,25}}(\b[BC][12]\b|\bN[12]\b|required|fluen\w+|is a must|native|business level)", I)
_OPTIONAL = re.compile(r"\bplus\b|advantage|nice to have|not (required|necessary|needed)|no (german|japanese|dutch)|beneficial|"
                       r"bonus|preferred|desirable|optional|von vorteil|would be|or english|willing", I)
_GERMAN = re.compile(r"\b(und|der|die|das|wir|mit|für|eine[nr]?|ist|oder|dein[e]?|bei)\b", I)
_DUTCH = re.compile(r"\b(het|een|wij|jij|jouw|voor|zijn|naar|niet|ook)\b", I)


def local_language(text):
    """Name of a local language the advert seems to require, or None."""
    words = max(1, len(text.split()))
    if len(re.findall(r"[\u3040-\u30ff\u4e00-\u9fff]", text)) > len(text) * 0.2:
        return "Japanese"
    if len(_GERMAN.findall(text)) / words > 0.09:
        return "German"
    if len(_DUTCH.findall(text)) / words > 0.09:
        return "Dutch"
    for line in re.split(r"[.\n;]", text):
        match = _LOCAL_NEEDED.search(line)
        if match and not _OPTIONAL.search(line):
            hit = match.group(0).lower()
            return "German" if "german" in hit or "deutsch" in hit else "Japanese" if "japan" in hit else "Dutch"
    return None


# ---- 4c. Fit score --------------------------------------------------------
STRONG, GOOD = 75, 55
INSURANCE = "Insurance or actuarial"
PLUS = [
    (8, INSURANCE, r"insur(ance|er|tech)|actuar|underwrit|annuit|pension"),
    (10, "Risk, pricing or trading data", r"\brisk\b.{0,40}(model|engine|platform|analytic|system|calculat)|pricing|reconcil|valuation|derivativ|"
                                       r"market data|trade lifecycle|\bp&l\b|\bpnl\b|portfolio analytics|regulatory report|quantitative"),
    (7, "Python web APIs", r"fast\s?api|django|flask"),
    (6, "Pandas or NumPy", r"pandas|numpy|polars"),
    (4, "SQL data stores", r"\bsql\b|postgres|snowflake"),
    (4, "Dashboards", r"streamlit|plotly|\bdash\b"),
    (4, "Automation or internal tools", r"internal tool|automation|self-service|modernis|moderniz"),
    (3, "AWS or Azure", r"\baws\b|\bazure\b"),
    (3, "Docker or CI/CD", r"docker|ci/cd|continuous integration"),
    (3, "Microservices or REST", r"micro-?services|\brest(ful)?\b|event-driven"),
]
MINUS = [
    (-6, "Asks for Kubernetes", r"kubernetes|\bk8s\b"),
    (-6, "Asks for Terraform", r"terraform|infrastructure as code"),
    (-8, "Big-data platform skills", r"databricks|\bspark\b|delta lake|iceberg|hadoop"),
    (-7, "LLM or ML building", r"\brag\b|langchain|langgraph|fine-?tun|vector (database|store|search)|pytorch|tensorflow|agentic framework"),
    (-10, "Trading-desk background", r"front[- ]office|trading desk|desk quant|work(ing)? directly with traders"),
]
# Words that surround "health insurance" and "pension" when they are staff benefits and not the job.
_BENEFITS = re.compile(r"benefits|perks|holidays?\b|vacation|days off|annual leave|sick (leave|pay)|parental|maternity|paternity|dental|medical|bonus|salary|assistance program|"
                       r"well-?being|\bgym\b|contribut\w+|401\s?\(?k|cycle|birthday|relocation|childcare", I)


def about_the_work(pattern, text):
    """True when the words appear somewhere other than a list of staff benefits."""
    for match in pattern.finditer(text):
        around = text[max(0, match.start() - 160):match.end() + 160]
        if len({word.group(0).lower() for word in _BENEFITS.finditer(around)}) < 2:
            return True
    return False


# Three or more of these mean the job itself is in another field, even when it also asks for Python.
OTHER_FIELD = ("Embedded or vehicle hardware work", [re.compile(pattern, I) for pattern in (
    r"\bembedded (software|systems?|linux|platform|development|c\b|engineer)", r"firmware", r"autosar", r"\bqnx\b|\brtos\b|real-time operating", r"yocto|device trees?|bootloader|board support|\bbsps?\b",
    r"\bi2c\b|\bspi\b|\bcan (bus|fd)\b|\bcan, (ethernet|lin|spi)|flexray", r"microcontroller|\bsocs?\b(?! (2|ii|analyst|type))", r"\bhil\b|hardware[- ]in[- ]the[- ]loop", r"iso 26262|functional safety",
    r"\bfpga\b|verilog|vhdl|\bvlsi\b", r"\badas\b|autonomous (driving|vehicle)|sensor fusion|lidar", r"oscilloscope|hardware debug|jtag", r"\bplcs?\b|\bscada\b", r"\bros ?2\b|robotics")])
_PLUS = [(points, label, re.compile(pattern, I)) for points, label, pattern in PLUS]
_MINUS = [(points, label, re.compile(pattern, I)) for points, label, pattern in MINUS]
_YEARS = re.compile(r"\b(1[0-9])\s*\+?\s*(?:or more )?years?[^.\n]{0,40}(experience|engineering|development)", I)
_CLEARANCE = re.compile(r"\b(sc|dv|security) clear(ed|ance)\b", I)


def assess(title, text):
    """Return score details, or None when the advert is not a Python role."""
    python_hits = len(PYTHON.findall(title + "\n" + text))
    if not python_hits:
        return None
    score, good, watch = 40, [], []
    if PYTHON.search(title):
        score += 20
        good.append("Python in the title")
    elif python_hits >= 3:
        score += 10
        good.append("Python throughout the advert")
    elif python_hits == 1:
        score -= 10
        watch.append("Python is mentioned only once")

    for points, label, pattern in _PLUS:
        if about_the_work(pattern, text) if label == INSURANCE else pattern.search(text):
            score += points
            good.append(label)
    for points, label, pattern in _MINUS:
        if pattern.search(text):
            score += points
            watch.append(label)

    label, signs = OTHER_FIELD
    if sum(bool(sign.search(title + "\n" + text)) for sign in signs) >= 3:
        score -= 40
        watch.append(label)

    counts = {name: len(pattern.findall(title + "\n" + text)) for name, pattern in _LANGUAGE_RE.items()}
    rival = max(counts, key=counts.get)
    if counts[rival] > python_hits and not PYTHON.search(title):
        score -= 20
        watch.append(f"{rival} looks like the main language")
    elif any(pattern.search(title) for pattern in _LANGUAGE_RE.values()):
        score -= 8
        watch.append("Shared with another language")
    if _YEARS.search(text):
        score -= 8
        watch.append("Asks for 10+ years")
    if re.search(r"\b(principal|distinguished|staff)\b", title, I):
        score -= 5
        watch.append("Very senior title")
    if _CLEARANCE.search(text):
        score -= 30
        watch.append("Security clearance")

    visa, language = visa_status(text), local_language(text)
    if visa == "yes" and score >= GOOD:  # a welcome extra, but it can't turn a poor match into a good one
        score += 8
    elif visa == "no":
        score -= 30
    if language:
        score -= 35
        watch.append(f"Needs {language}")

    score = max(0, min(100, score))
    return {
        "score": score,
        "fit": "strong" if score >= STRONG else "good" if score >= GOOD else "stretch",
        "good": good, "watch": watch, "visa": visa, "language": language, "cv": suggested_cv(title),
    }


def suggested_cv(title):
    if re.search(r"\bdata\b|\betl\b|analytics|pipeline|reporting", title, I) and not re.search(r"software", title, I):
        return "Data"
    if re.search(r"\blead\b|principal|staff|\bvp\b|vice president|architect", title, I):
        return "Lead"
    return "Python (individual contributor)"
