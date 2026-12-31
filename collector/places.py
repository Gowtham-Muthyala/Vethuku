"""Part 3: decide which of the wanted countries an advert's location belongs to."""
from __future__ import annotations

import re

COUNTRIES = {
    "GB": ("United Kingdom", r"united kingdom|great britain|\buk\b|\bgbr?\b|england|scotland|\bwales\b|northern ireland|"
           r"london|glasgow|edinburgh|manchester|birmingham|bristol|leeds|liverpool|bournemouth|cardiff|belfast|cambridge|"
           r"oxford|reading|brighton|hove|nottingham|sheffield|newcastle|aberdeen|dundee|knutsford|northampton|halifax|"
           r"swindon|milton keynes|southampton|guildford|norwich|leicester|coventry|exeter|swansea|chester|ipswich|peterborough"),
    "IE": ("Ireland", r"(?<!northern )\bireland\b|\birl\b|dublin|\bcork\b|galway|limerick|waterford|letterkenny"),
    "DE": ("Germany", r"germany|deutschland|\bdeu\b|berlin|munich|münchen|muenchen|frankfurt|hamburg|cologne|köln|koeln|"
           r"düsseldorf|dusseldorf|stuttgart|leipzig|dresden|nuremberg|nürnberg|hannover|karlsruhe|heidelberg|bonn|eschborn|walldorf"),
    "NL": ("Netherlands", r"netherlands|nederland|\bnld\b|amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag|delft|haarlem|groningen"),
    "JP": ("Japan", r"\bjapan\b|\bjpn\b|tokyo|osaka|kyoto|fukuoka|yokohama|nagoya"),
}
_COUNTRY_RE = {code: re.compile(pattern, re.I) for code, (_, pattern) in COUNTRIES.items()}
_NAMED = {
    "GB": re.compile(r"united kingdom|great britain|\buk\b|\bgbr?\b|england|scotland|\bwales\b|northern ireland", re.I),
    "IE": re.compile(r"(?<!northern )\bireland\b|\birl\b", re.I),
    "DE": re.compile(r"germany|deutschland|\bdeu\b", re.I),
    "NL": re.compile(r"netherlands|nederland|\bnld\b", re.I),
    "JP": re.compile(r"\bjapan\b|\bjpn\b", re.I),
}
_US_STATE = (r"A[LKZR]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]")
# Case-sensitive on purpose for the state codes, so ", IN" is Indiana but "in" is not.
_ELSEWHERE = re.compile(
    rf"(,\s*(?:{_US_STATE})\b)|(?i:\b(?:united states|usa|canada|ontario|australia|new south wales|south africa|new zealand|"
    r"connecticut|massachusetts|alabama|kentucky|texas|california|new york|ohio|india|poland|romania|spain|singapore|hong kong)\b)")
_VAGUE = re.compile(r"^\s*$|^\d+\s+locations?$|multiple|various", re.I)


def is_vague(text):
    """True when the listing only says something like '3 Locations'."""
    return bool(_VAGUE.search(text or ""))


def countries_in(*places):
    """Wanted country codes found in the given location strings, in a fixed order."""
    found = set()
    for place in places:
        for part in re.split(r"[;|/•\n]|\s+or\s+|\s+and\s+", place or ""):
            part = part.strip()
            if not part:
                continue
            if part.upper() in COUNTRIES:
                found.add(part.upper())
                continue
            named = {code for code, pattern in _NAMED.items() if pattern.search(part)}
            if named:
                found |= named
            elif not _ELSEWHERE.search(part):
                found |= {code for code, pattern in _COUNTRY_RE.items() if pattern.search(part)}
    return [code for code in COUNTRIES if code in found]
