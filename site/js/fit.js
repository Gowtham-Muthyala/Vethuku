/* Part 13: the fit score for jobs you add yourself. The rules come from collector/scoring.py inside the job data,
   and the steps below follow assess() there line by line, so a job scores the same whichever way it arrived. */
import { FIT, el, icon } from "./core.js";

let R = null;
// Python counts letters such as ü and を as part of a word and JavaScript doesn't, so \b, \w and \W are spelled out.
const WORD = "\\p{L}\\p{N}_", EDGE = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;
const same = (pattern) => { let inside = false; return pattern.replace(/\\.|\[|\]/gs, (part) => { if (part === "[") inside = true; else if (part === "]") inside = false; return part === "\\b" ? EDGE : part === "\\w" ? (inside ? WORD : `[${WORD}]`) : part === "\\W" ? `[^${WORD}]` : /^\\[^\w\\^$.*+?()[\]{}|/]$/.test(part) ? part[1] : part; }); };
const one = (pattern) => new RegExp(same(pattern), "iu"), all = (pattern) => new RegExp(same(pattern), "giu");
const count = (pattern, text) => (text.match(pattern) || []).length;
export function setRules(raw) {
  if (!raw) return;
  R = { ...raw, python: all(raw.python), skills: raw.skills.map(([name, have, p]) => [name, have, one(p)]), languages: new Set(raw.languages), parts: raw.parts.map(([name, p]) => [name, one(p)]), softWords: one(raw.softWords), either: one(raw.either),
    benefits: all(raw.benefits), domain: raw.domain.map(([points, label, p]) => [points, label, all(p)]), fields: raw.fields.map(([label, points, list]) => [label, points, list.map(one)]), other: raw.other.map(([name, p]) => [name, all(p)]),
    flags: raw.flags.map(([points, label, p, where]) => [points, label, one(p), where]), noVisa: one(raw.noVisa), yesVisa: one(raw.yesVisa), tongues: raw.tongues.map(([name, named, words, share]) => [name, one(named), words && all(words), share]), scripts: raw.scripts.map(([name, letters]) => [name, new RegExp(letters, "g")]), localNeeded: one(raw.localNeeded), optional: one(raw.optional), cv: raw.cv.map(([name, yes, no]) => [name, one(yes), no && one(no)]) };
}
/** Python rounds halves to the even number. */
const round = (n) => { const low = Math.floor(n), rest = n - low; return rest > .5 || (rest === .5 && low % 2) ? low + 1 : low; };

function aboutTheWork(pattern, text) {
  return [...text.matchAll(pattern)].some((match) => new Set((text.slice(Math.max(0, match.index - 160), match.index + match[0].length + 160).match(R.benefits) || []).map((word) => word.toLowerCase())).size < 2);
}
function namedSkills(title, text) {
  const named = new Map(); let part = "duties";
  for (const [n, line] of [title, ...text.split(/\n|(?<=[.;])\s+(?=[A-Z])/)].entries()) {
    if (n && line.length < 90) part = R.parts.find(([, heading]) => heading.test(line))?.[0] || part;
    let here = R.skills.filter(([, , pattern]) => pattern.test(line));
    if (here.length > 1 && R.either.test(line)) { const best = Math.max(0, ...here.filter(([name]) => R.languages.has(name)).map(([, have]) => have)); here = here.filter(([name, have]) => !R.languages.has(name) || have >= best); }
    const where = !n ? "title" : part !== "background" && R.softWords.test(line) ? "optional" : part;
    for (const [name] of here) named.set(name, (named.get(name) || new Set()).add(where));
  }
  return new Map([...named].map(([name, places]) => [name, places.has("title") || places.has("required") || (places.has("duties") && !places.has("optional")) ? 1 : R.soft]));
}
function localLanguage(text) {
  for (const [name, letters] of R.scripts) if (count(letters, text) > text.length * .2) return name;
  const words = Math.max(1, text.split(/\s+/).filter(Boolean).length); let best = null, top = 0;
  for (const [name, , pattern, share] of R.tongues) { const found = pattern ? count(pattern, text) / words : 0; if (found > share && found > top) { best = name; top = found; } }
  if (best) return best;
  for (const line of text.split(/[.\n;]/)) {
    const hit = R.localNeeded.exec(line)?.[0];
    if (hit && !R.optional.test(line)) return R.tongues.find(([, named]) => named.test(hit))?.[0] || null;
  }
  return null;
}
/** The same details a collected job has, or null when the advert never mentions Python or the rules aren't here yet. */
export function assess(title, text) {
  if (!R) return null;
  const everything = `${title}\n${text}`, hits = count(R.python, everything); if (!hits) return null;
  const at = title.search(R.python), inTitle = at >= 0, have = new Map(R.skills.map(([name, amount]) => [name, amount])), asked = namedSkills(title, text);
  let held = 0, total = 0; for (const [name, weight] of asked) { held += weight * have.get(name); total += weight; }
  let score = 10 + 70 * ((held + 1) / (total + 2)) + (inTitle ? 12 : hits >= 3 ? 6 : 0);
  const firm = [...asked.keys()].sort((a, b) => asked.get(b) - asked.get(a)), good = firm.filter((name) => have.get(name) >= 1), extra = [], warn = [];
  const watch = firm.filter((name) => have.get(name) < 1).map((name) => `${asked.get(name) === 1 ? "Asks for" : "Nice to have:"} ${name}${have.get(name) >= .4 ? " (you have some)" : ""}`);
  const lose = (points, label) => { score -= points; warn.push(label); };
  for (const [points, label, pattern] of R.domain) if (label === R.insurance ? aboutTheWork(pattern, text) : text.search(pattern) >= 0) { score += points; extra.push(label); }
  if ((asked.get("Python") || 0) < 1) lose(20, "Python is only a nice-to-have"); else if (hits === 1) lose(6, "Python is mentioned only once");
  for (const [label, points, signs] of R.fields) if (signs.filter((sign) => sign.test(everything)).length >= 3) lose(points, label);
  const [rival, times] = R.other.map(([name, pattern]) => [name, count(pattern, everything)]).reduce((top, next) => (next[1] > top[1] ? next : top));
  if (times > hits + 1 && !inTitle) lose(20, `${rival} looks like the main language`);
  else { const first = Math.min(...R.other.map(([, pattern]) => title.search(pattern)).filter((place) => place >= 0)); if (first !== Infinity) { const leads = !inTitle || first < at; lose(leads ? 18 : 10, leads ? "Another language comes first" : "Shared with another language"); } }
  for (const [points, label, pattern, where] of R.flags) if (pattern.test(where === "title" ? title : text)) lose(points, label);
  const visa = R.noVisa.test(text) ? "no" : R.yesVisa.test(text) ? "yes" : "unknown", language = localLanguage(text);
  if (visa === "yes" && score >= R.goodAt) score += 5; else if (visa === "no") score -= 30;
  if (language) lose(35, `Needs ${language}`);
  score = round(Math.max(0, Math.min(100, score)));
  return { score, fit: score >= R.strongAt ? "strong" : score >= R.goodAt ? "good" : "stretch", good: [...extra, ...good].slice(0, R.shown + 2), watch: [...warn, ...watch.slice(0, R.shown)], visa, language,
    cv: R.cv.find(([, yes, no]) => yes.test(title) && !no?.test(title))?.[0] || R.cvOther };
}
/** "Why it's a good fit", the same on the Jobs page and in the tracker. */
export const whyBox = (job) => el("section", { class: "why" }, el("h3", {}, `Why it’s a ${FIT[job.fit].toLowerCase()}`),
  job.good.length > 0 && el("ul", { class: "ticks" }, job.good.map((text) => el("li", {}, icon("check"), text))), job.watch.length > 0 && el("ul", { class: "ticks watch" }, job.watch.map((text) => el("li", {}, icon("x"), text))),
  el("p", {}, { yes: "The advert mentions sponsorship.", no: "The advert says there is no sponsorship.", unknown: "The advert doesn’t mention sponsorship, so ask on the first call." }[job.visa], ` Start from your ${job.cv} CV.`));
