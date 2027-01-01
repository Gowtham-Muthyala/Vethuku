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
           r"düsseldorf|dusseldorf|stuttgart|leipzig|dresden|nuremberg|nürnberg|hannover|karlsruhe|heidelberg|bonn|eschborn|walldorf|"
           r"mannheim|dortmund|\bessen\b|bremen|münster|aachen|augsburg|darmstadt|\bmainz|wiesbaden|potsdam|freiburg|\bulm\b|regensburg|erlangen|braunschweig|wolfsburg|\bkiel\b|lübeck|"
           r"magdeburg|\bjena\b|erfurt|rostock|saarbrücken|kassel|paderborn|bielefeld|bochum|duisburg|wuppertal|ingolstadt|würzburg|konstanz|oldenburg|osnabrück|garching|ismaning|unterföhring|"
           r"heilbronn|ludwigshafen|koblenz|chemnitz|göttingen|leverkusen|ratingen|kornwestheim|friedrichshafen|ottobrunn|gütersloh"),
    "NL": ("Netherlands", r"netherlands|nederland|\bnld\b|amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag|delft|haarlem|groningen|leiden|arnhem|nijmegen|tilburg|hilversum|zwolle|apeldoorn|amersfoort|hoofddorp|schiphol"),
    "JP": ("Japan", r"\bjapan\b|\bjpn\b|tokyo|osaka|kyoto|fukuoka|yokohama|nagoya"),
    "FR": ("France", r"\bfrance\b|\bfra\b|\bparis\b|\blyon\b|toulouse|bordeaux|nantes|\blille\b|marseille|grenoble|strasbourg|montpellier|rennes|sophia antipolis|aix-en-provence|la défense"),
    "ES": ("Spain", r"\bspain\b|españa|\besp\b|madrid|barcelona|valencia|málaga|malaga|seville|sevilla|bilbao|zaragoza|alicante|\bpalma\b"),
    "PT": ("Portugal", r"portugal|\bprt\b|lisbon|lisboa|\bporto\b(?! alegre)|\bbraga\b|coimbra|aveiro"),
    "IT": ("Italy", r"\bitaly\b|\bitalia\b|\bita\b|\bmilan\b|milano|\brome\b|\broma\b|turin|torino|bologna|florence|firenze|\bnaples\b|napoli|padova|padua|genoa|trieste"),
    "BE": ("Belgium", r"belgium|belgique|belgië|\bbel\b|brussels|bruxelles|antwerp|\bghent\b|\bgent\b|leuven|louvain|liège|\bzaventem"),
    "LU": ("Luxembourg", r"luxembourg|luxemburg|\blux\b"),
    "AT": ("Austria", r"austria|österreich|\baut\b|\bvienna\b|\bwien\b|\bgraz\b|\blinz\b|salzburg|innsbruck"),
    "CH": ("Switzerland", r"switzerland|schweiz|suisse|\bche\b|zurich|zürich|geneva|genève|\bbasel\b|lausanne|\bzug\b|\bbern\b|winterthur|lugano"),
    "SE": ("Sweden", r"sweden|sverige|\bswe\b|stockholm|gothenburg|göteborg|malmö|malmo|\blund\b|uppsala|linköping"),
    "DK": ("Denmark", r"denmark|danmark|\bdnk\b|copenhagen|københavn|aarhus|odense|aalborg|ballerup"),
    "NO": ("Norway", r"\bnorway\b|\bnorge\b|\bnor\b|\boslo\b|bergen|trondheim|stavanger"),
    "FI": ("Finland", r"finland|suomi|\bfin\b|helsinki|\bespoo\b|tampere|\bturku\b|\boulu\b"),
    "PL": ("Poland", r"\bpoland\b|polska|\bpol\b|warsaw|warszawa|krakow|kraków|cracow|wroclaw|wrocław|gdansk|gdańsk|poznan|poznań|katowice|\blodz\b|łódź|gdynia|lublin"),
    "CZ": ("Czechia", r"czech|česk|\bcze\b|prague|\bpraha\b|\bbrno\b|ostrava"),
    "SK": ("Slovakia", r"slovakia|slovensko|\bsvk\b|bratislava|košice|kosice"),
    "HU": ("Hungary", r"hungary|magyarország|\bhun\b|budapest|debrecen|szeged"),
    "RO": ("Romania", r"romania|românia|\brou\b|bucharest|bucurești|cluj|\biasi\b|\biași\b|timisoara|timișoara|brasov|brașov"),
    "BG": ("Bulgaria", r"bulgaria|\bbgr\b|\bsofia\b(?! antipolis)|plovdiv|\bvarna\b"),
    "GR": ("Greece", r"greece|hellas|\bgrc\b|\bathens\b|thessaloniki"),
    "CY": ("Cyprus", r"cyprus|\bcyp\b|limassol|nicosia|larnaca"),
    "MT": ("Malta", r"\bmalta\b|\bmlt\b|valletta|sliema|st\.? julian"),
    "HR": ("Croatia", r"croatia|hrvatska|\bhrv\b|zagreb"),
    "SI": ("Slovenia", r"slovenia|slovenija|\bsvn\b|ljubljana|maribor"),
    "EE": ("Estonia", r"estonia|eesti|tallinn|\btartu\b"),
    "LV": ("Latvia", r"latvia|\blva\b|\briga\b"),
    "LT": ("Lithuania", r"lithuania|\bltu\b|vilnius|kaunas"),
}
ANYWHERE = "EU"  # a job that only says "Europe" or "EMEA"
SHORT = {"GB": "UK", ANYWHERE: "Anywhere in Europe"}
NAMES = {**{code: SHORT.get(code, name) for code, (name, _) in COUNTRIES.items()}, ANYWHERE: SHORT[ANYWHERE]}
_EUROPE = re.compile(r"\beurope(an union)?\b|\bemea\b|^eu$|\beu\b(?=[\s-]*(remote|based|only|wide))|remote[\s,(-]*\beu\b", re.I)
_COUNTRY_RE = {code: re.compile(pattern, re.I) for code, (_, pattern) in COUNTRIES.items()}
_NAMED = {code: re.compile(pattern, re.I) for code, pattern in {
    "GB": r"united kingdom|great britain|\buk\b|\bgbr?\b|england|scotland|\bwales\b|northern ireland", "IE": r"(?<!northern )\bireland\b|\birl\b", "DE": r"germany|deutschland|\bdeu\b",
    "NL": r"netherlands|nederland|\bnld\b", "JP": r"\bjapan\b|\bjpn\b", "FR": r"\bfrance\b|\bfra\b", "ES": r"\bspain\b|españa|\besp\b", "PT": r"portugal|\bprt\b", "IT": r"\bitaly\b|\bitalia\b|\bita\b",
    "BE": r"belgium|belgique|belgië", "LU": r"luxembourg", "AT": r"\baustria\b|österreich", "CH": r"switzerland|schweiz|suisse", "SE": r"sweden|sverige", "DK": r"denmark|danmark", "NO": r"\bnorway\b|\bnorge\b", "FI": r"finland",
    "PL": r"\bpoland\b|polska", "CZ": r"czech", "SK": r"slovakia", "HU": r"hungary", "RO": r"romania", "BG": r"bulgaria", "GR": r"greece", "CY": r"cyprus", "MT": r"\bmalta\b", "HR": r"croatia", "SI": r"slovenia", "EE": r"estonia", "LV": r"latvia", "LT": r"lithuania",
}.items()}
_US_STATE = (r"A[LKZR]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]")
# Case-sensitive on purpose for the state codes, so ", IN" is Indiana but "in" is not.
_ELSEWHERE = re.compile(
    rf"(,\s*(?:{_US_STATE})\b)|(?i:\b(?:united states|usa|canada|ontario|australia|new south wales|south africa|new zealand|"
    r"connecticut|massachusetts|alabama|kentucky|texas|california|new york|ohio|florida|georgia|india|singapore|hong kong|brazil|brasil|mexico|argentina|chile|colombia|venezuela|philippines|malaysia|thailand|vietnam|china|taiwan|korea|israel|turkey|ukraine|serbia|egypt|nigeria|kenya|dubai)\b)")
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
            if part.upper() in NAMES:
                found.add(part.upper())
                continue
            named = {code for code, pattern in _NAMED.items() if pattern.search(part)}
            if named:
                found |= named
            elif not _ELSEWHERE.search(part):
                found |= {code for code, pattern in _COUNTRY_RE.items() if pattern.search(part)}
    if not found and any(_EUROPE.search(place or "") for place in places):
        found.add(ANYWHERE)
    if len(found) > 1:
        found.discard(ANYWHERE)
    return [code for code in NAMES if code in found]
