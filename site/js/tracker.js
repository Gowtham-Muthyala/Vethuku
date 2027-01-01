/* Part 2: the application tracker. Everything here stays in this browser. */
import { $, DAY, ago, button, companyKey, copy, daysAgo, download, el, emptyBox, fromDay, icon, isBoard, isoDay, logo, plainText, plural, scoreRing, settings, shortDate, sourceName, startOfToday, tidy, toast, webLink } from "./core.js";
import { assess, whyBox } from "./fit.js";
import { fromPage, splitHeader, tidyAdvert, tidyText } from "./format.js";
import { openBrief, resumeSection, resumesForBackup, resumesFromBackup } from "./resumes.js";
import { database, saveShared } from "./store.js";
import { daysInStage, moved, roundLine, timeline } from "./timeline.js";
import { readable, shownText } from "./translate.js";

export const STAGES = ["To apply", "Applied", "Interviewing", "Offer", "Rejected"];
const DONE = new Set(["Offer", "Rejected"]);
const items = new Map();
export const liveScores = new Map(); // tracked job id to its advert, for jobs saved before scores were kept
const view = { layout: settings.read("layout", "board"), filter: "all", sort: ["updated", -1], more: {} };
let onChange = () => {}, draft = null; // a half-filled Add a job form is kept until it is added

// ---- 2a. Data -------------------------------------------------------------
export const allItems = () => [...items.values()];
export async function loadTracker(changed) {
  onChange = changed;
  await refill().catch(() => toast("This browser is blocking storage, so tracker changes won’t be kept."));
}
async function refill() { const all = await database.all(); items.clear(); for (const item of all) items.set(item.id, item); }
/** After another tab or device changed something. */
export async function reloadTracker() { await refill(); onChange(); drawTracker(); }
function store(item) {
  items.set(item.id, item);
  database.put([item]).catch(() => toast("That change could not be saved in this browser."));
}
function update(item, changes, { quiet = false } = {}) {
  const now = items.get(item.id) || item; // an open panel may be older than what another device just sent
  const next = { ...now, ...(changes.status && changes.status !== now.status && { history: moved(now, changes.status) }), ...changes, updatedAt: Date.now() };
  store(next); onChange(); if (!quiet) drawTracker();
  return next;
}
export function removeItem(id) { items.delete(id); database.remove(id).catch(() => {}); onChange(); drawTracker(); }

// ---- Jobs you add yourself. The label can be switched off for each one. ----
const byHand = (item) => item.id.startsWith("own-"), isManual = (item) => byHand(item) && item.manual !== false;
const siteOf = (item) => { try { return new URL(item.url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** The score and reasons for a job added by hand, worked out again whenever its title or description changes. */
function scored(item) { const text = advertText(item), found = text && assess(item.role, text); return found || Object.fromEntries(["score", "fit", "good", "watch", "visa", "language", "cv"].map((key) => [key, undefined])); }
const twin = (item) => allItems().find((other) => other.id !== item.id && ((webLink(item.url) && webLink(item.url) === webLink(other.url)) || (companyKey(item.company) === companyKey(other.company) && tidy(item.role) === tidy(other.role))));

// ---- When the employer posted it. Jobs saved before dates were kept borrow the one on the Jobs page. ----
/** { at, listed }: a day, and whether it is only the day a job board listed the advert. */
function postedOn(item) {
  if (item.posted !== undefined) return { at: fromDay(item.posted), listed: !!item.postedListed };
  const live = postedFrom(liveScores.get(item.id)); return { at: fromDay(live.posted), listed: !!live.postedListed };
}
const postedFrom = (job) => (job?.posted ? { posted: isoDay(new Date(job.posted)), postedListed: job.listed ?? isBoard(job.source) } : {});
const postedLine = (item) => { const { at, listed } = postedOn(item); return at ? `${listed ? "Listed" : "Posted"} ${daysAgo(at)}` : ""; };
/** "3 days after posting", or nothing when a date is missing or the advert was posted again later. */
function speed(item) {
  const { at, listed } = postedOn(item), applied = fromDay(item.applied); if (!at || !applied || applied < at) return "";
  const days = Math.round((applied - at) / DAY), word = listed ? "listing" : "posting"; return days ? `${plural(days, "day")} after ${word}` : `same day as ${word}`;
}
/** Keeps the borrowed dates for when the advert leaves the Jobs page. Only called once this device has the latest data, so nothing newer is overwritten. */
export async function keepPosted() {
  await refill();
  const found = allItems().filter((item) => item.posted === undefined && liveScores.get(item.id)?.posted).map((item) => ({ ...item, ...postedFrom(liveScores.get(item.id)) }));
  if (!found.length) return; for (const item of found) items.set(item.id, item); database.put(found).catch(() => {});
}

/** Attaches a stored resume to a job, or takes it off. */
export function setResume(item, resume, quiet = false) { return update(items.get(item.id) || item, { resume: resume || undefined }, { quiet }); }
const lacksResume = (item) => !item.resume && (item.status === "Applied" || item.status === "Interviewing");

/** Moving to Applied fills in today's date and a reminder one week later, unless they are already set. */
function stageChanges(item, status) {
  const changes = { status, skipped: undefined };
  if (status === "Applied" && !item.applied) Object.assign(changes, { applied: isoDay(), next: item.next || "Follow up", nextDate: item.nextDate || isoDay(new Date(Date.now() + 7 * DAY)) });
  if (status === "Rejected") Object.assign(changes, { next: "", nextDate: "" });
  return changes;
}
/** Skipped jobs keep everything and leave the board. The Skipped filter shows them, and they can be put back. */
function skipItem(item, on = true) {
  const before = item, after = update(item, { skipped: on || undefined });
  toast(on ? "Skipped" : "Back in To apply", () => { store({ ...before, updatedAt: Date.now() }); onChange(); drawTracker(); });
  return after;
}
/** The advert with its title, company, location and link on top, or only those when no advert is saved. */
function copyAdvert(item) {
  const text = advertText(item), top = [item.role, item.company, item.location, item.url].filter(Boolean).join("\n");
  copy(text ? `${top}\n\n${shownText(text)}` : top, text ? "Advert copied" : "Title and link copied. This job has no saved advert.");
}
export function moveItem(item, status) {
  if (item.status === status) return item;
  const before = item, after = update(item, stageChanges(item, status));
  toast(`${status === "To apply" ? "Moved to To apply" : `Marked as ${status}`}`, () => { store({ ...before, updatedAt: Date.now() }); onChange(); drawTracker(); });
  return after;
}
export function addFromJob(job, status) {
  const existing = items.get("job-" + job.id);
  if (existing) return moveItem(existing, status);
  const blank = { id: "job-" + job.id, jobId: job.id, ref: job.ref, company: job.company, role: job.title, location: job.location, source: job.source, score: job.score, fit: job.fit, url: job.apply, salary: job.salary || "", good: job.good, watch: job.watch, visa: job.visa, language: job.language, cv: job.cv, ...postedFrom(job),
    recruiter: "", applied: "", next: "", nextDate: "", notes: "", jd: job.jd, createdAt: Date.now(), updatedAt: Date.now() };
  const item = { ...blank, ...stageChanges(blank, status), history: [{ stage: status, at: isoDay() }] };
  store(item); onChange(); drawTracker();
  return item;
}

// ---- 2b. Finding out whether a job is already tracked ----------------------------
export function makeMatcher() {
  const list = allItems(), byName = new Map(list.map((item) => [companyKey(item.company) + "|" + tidy(item.role), item]));
  const texts = list.map((item) => [`${item.url} ${item.role} ${item.ref || ""}`.toUpperCase(), item]);
  return (job) => {
    // Repeats of one opening are merged by the collector, so any of their references counts.
    for (const advert of [job, ...(job.copies || [])]) {
      const own = items.get("job-" + advert.id); if (own) return { same: own };
      const ref = advert.ref.toUpperCase().replace(/^.*\//, "");
      if (ref.length < 6 || !/\d{5}|[0-9A-F]{8}-/.test(ref)) continue;
      for (const [text, item] of texts) {
        const at = text.indexOf(ref);
        if (at >= 0 && !/\d/.test(text[at - 1] || "") && !/\d/.test(text[at + ref.length] || "")) return { same: item };
      }
    }
    // Same title at the same employer can be a new vacancy, so it is only pointed out, never hidden.
    const similar = byName.get(companyKey(job.company) + "|" + tidy(job.title));
    return similar ? { similar } : {};
  };
}

// ---- 2c. Import and export --------------------------------------------------
function stageFrom(text) {
  const value = (text || "").toLowerCase();
  if (/reject|closed|withdr|declin|ghost|expired/.test(value)) return "Rejected";
  if (/offer/.test(value)) return "Offer";
  if (/interview|screen|assess|round|test|conversation/.test(value)) return "Interviewing";
  return /to apply|saved|wish|draft/.test(value) || !value ? "To apply" : "Applied";
}
const day = (value) => (/^\d{4}-\d{2}-\d{2}/.test(value || "") ? value.slice(0, 10) : "");
export async function importData(text) {
  const data = JSON.parse(text);
  let incoming;
  const ids = data.jobfinderBackup ? await resumesFromBackup(data.resumes) : new Map();
  if (data.jobfinderBackup) incoming = data.items.filter((item) => item?.id && item.company && STAGES.includes(item.status)).map((item) => (item.resume && ids.has(item.resume.file) ? { ...item, resume: { ...item.resume, file: ids.get(item.resume.file) } } : item));
  else if (Array.isArray(data.jobs)) {
    incoming = data.jobs.map((job) => {
      const routine = !job.next || job.next === "Review & apply"; // the Hub fills these in by itself
      return { id: "hub-" + job.id, company: job.company || "Not named", role: job.role || "", status: stageFrom(job.status), location: job.location || "", source: job.source || "", url: job.url || "",
        salary: job.salary || "", recruiter: [job.recruiter, job.referrer].filter(Boolean).join(", "), applied: day(job.applied), next: routine ? "" : job.next, nextDate: routine ? "" : day(job.nextDate),
        notes: job.notes || "", jdText: job.jd || "", createdAt: job.createdAt || Date.now(), updatedAt: job.updatedAt || Date.now() };
    });
  } else throw new Error("unknown file");
  const wanted = incoming.filter((item) => !items.has(item.id) || items.get(item.id).updatedAt < item.updatedAt);
  for (const item of wanted) { const had = items.get(item.id) || {}; for (const key of ["resume", "history", "rounds", "roundsTotal", "skipped", "posted", "postedListed"]) if (had[key] && !item[key]) item[key] = had[key]; items.set(item.id, item); } // the Hub knows nothing about these
  await database.put(wanted);
  if (data.jobfinderBackup && data.skipped) { settings.write("skipped", { ...settings.read("skipped", {}), ...data.skipped }); await saveShared(); }
  onChange(); drawTracker();
  return { read: incoming.length, added: wanted.length };
}
export async function exportBackup() {
  download(`vethuku-backup-${isoDay()}.json`, JSON.stringify({ jobfinderBackup: 3, items: allItems(), resumes: await resumesForBackup(), skipped: settings.read("skipped", {}) }));
  settings.write("backup", Date.now());
}
export function exportCsv() {
  const cell = (value) => { let text = String(value ?? ""); if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; return `"${text.replace(/"/g, '""')}"`; };
  const rows = [["Company", "Role", "Stage", "Posted", "Applied", "Days from posting to applying", "Days in stage", "Interviews", "Next step", "Next date", "Location", "Salary", "Contact", "Source", "Resume", "Link", "Notes"],
    ...allItems().map((i) => [i.company, i.role, i.skipped ? "Skipped" : i.status, postedOn(i).at ? isoDay(postedOn(i).at) : "", i.applied, speed(i) ? Math.round((fromDay(i.applied) - postedOn(i).at) / DAY) : "", daysInStage(i), roundLine(i), i.next, i.nextDate, i.location, i.salary, i.recruiter, isManual(i) ? "Added manually" : i.source && !i.id.startsWith("hub-") ? sourceName(i.source) : i.source, i.resume?.name, i.url, i.notes])];
  download(`job-tracker-${isoDay()}.csv`, "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n"), "text/csv");
}
export function exportHub() {
  const jobs = allItems().filter((item) => item.status === "To apply" && !item.skipped && !item.id.startsWith("hub-"));
  if (!jobs.length) return toast("There are no new To apply jobs to send.");
  download(`found_jobs_${isoDay()}.json`, JSON.stringify(jobs.map((i) => ({ company: i.company, role: i.role, location: i.location, url: i.url, source: i.source ? sourceName(i.source) : "Vethuku", dateFound: isoDay(new Date(i.createdAt)), jd: advertText(i) })), null, 1));
}
const advertText = (item) => item.jdText ? plainText(tidyText(item.jdText).innerHTML) : advertAsText(item.jd || "");

// ---- 2d. Progress -----------------------------------------------------------
export function appliedThisWeek() {
  const today = new Date(startOfToday()), monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return allItems().filter((item) => item.applied && fromDay(item.applied) >= monday && fromDay(item.applied) <= today).length;
}
const isDue = (item) => !item.skipped && !DONE.has(item.status) && item.nextDate && fromDay(item.nextDate) <= startOfToday();
export const dueCount = () => allItems().filter(isDue).length;

// ---- 2e. Page ---------------------------------------------------------------
function statusLine(item) {
  if (item.nextDate && !DONE.has(item.status)) {
    const date = fromDay(item.nextDate), late = startOfToday() - date, label = item.next || "Next step";
    return el("span", { class: late >= 0 ? "due" : "" }, icon("calendar-clock"), late > 0 ? `${label}, due ${shortDate(date)}` : late === 0 ? `${label} today` : `${label} on ${shortDate(date)}`);
  }
  const applied = fromDay(item.applied);
  return el("span", {}, icon("clock"), applied ? `Applied ${daysAgo(applied)}` : `Added ${daysAgo(item.createdAt)}`);
}
function visible() {
  const words = $("tracker-search").value.toLowerCase().split(/\s+/).filter(Boolean);
  return allItems().filter((item) => {
    if (!item.skipped !== (view.filter !== "skipped")) return false;
    if (view.filter === "due" && !isDue(item)) return false;
    if (view.filter === "manual" && !isManual(item)) return false;
    if (view.filter === "bare" && !lacksResume(item)) return false;
    if (view.layout === "table" && STAGES.includes(view.filter) && item.status !== view.filter) return false;
    const text = `${item.company} ${item.role} ${item.location} ${item.recruiter} ${item.notes} ${item.resume?.name || ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
export function drawTracker() {
  const all = allItems(), every = all.filter((item) => !item.skipped), skipped = all.length - every.length, count = (stage) => every.filter((item) => item.status === stage).length;
  $("tracker-summary").textContent = every.length ? `${count("Applied")} waiting for a reply, ${count("Interviewing")} interviewing, ${count("Rejected")} rejected` : "";
  for (const node of document.querySelectorAll("[data-layout]")) node.setAttribute("aria-pressed", String(node.dataset.layout === view.layout));
  const chips = [["all", "All", every.length], ["due", "Needs action", dueCount()], ["bare", "No resume", every.filter(lacksResume).length], ...(every.some(isManual) ? [["manual", "Added manually", every.filter(isManual).length]] : []), ...(skipped ? [["skipped", "Skipped", skipped]] : []), ...(view.layout === "table" ? STAGES.map((stage) => [stage, stage, count(stage)]) : [])];
  if (!chips.some(([key]) => key === view.filter)) view.filter = "all";
  $("tracker-chips").replaceChildren(...(all.length ? chips : []).map(([key, label, n]) => el("button", { type: "button", "aria-pressed": String(view.filter === key), onclick: () => { view.filter = key; drawTracker(); } }, label, el("b", {}, String(n)))));
  if ($("page-tracker").hidden) return;
  const list = visible();
  if (!all.length) return $("tracker-body").replaceChildren(emptyBox("Your tracker is empty", "Save a job from the Jobs page, or bring in the list from your Job Hunt Hub.", el("p", { class: "row-btns" }, button("Bring in my Hub", "upload", () => $("data-dialog").showModal(), { class: "btn primary" }), button("Add a job", "plus", () => openItem()))));
  $("tracker-body").replaceChildren(list.length || view.layout === "board" ? (view.layout === "board" ? board(list) : table(list)) : emptyBox("Nothing matches", "Try another word or choose All."));
}
const ring = (item) => { const from = item.fit ? item : liveScores.get(item.id); return from ? scoreRing(from.score, from.fit, "small") : ""; };
/** Copy and skip on a To apply card, so the job doesn't have to be opened. */
function quick(item) {
  const name = `${item.role || "No title"} at ${item.company}`, tool = (label, picture, onclick) => el("button", { type: "button", class: "icon-btn", title: label, "aria-label": `${label}: ${name}`, onclick }, icon(picture));
  const leave = (event) => {
    const card = event.currentTarget.closest(".card"), next = (card.nextElementSibling || card.previousElementSibling)?.dataset.id;
    skipItem(items.get(item.id), !item.skipped); [...document.querySelectorAll(".card")].find((one) => one.dataset.id === next)?.querySelector(".card-foot .icon-btn:last-child")?.focus({ preventScroll: true });
  };
  return el("span", { class: "quick" }, tool("Copy advert", "copy", () => copyAdvert(item)), item.skipped ? tool("Put back", "check", leave) : tool("Skip", "eye-off", leave));
}
function board(list) {
  return el("div", { class: "board" }, STAGES.map((stage) => {
    const cards = list.filter((item) => item.status === stage).sort((a, b) => (isDue(b) - isDue(a)) || b.updatedAt - a.updatedAt), limit = view.more[stage] || 20;
    const column = el("section", { class: "column", "data-stage": stage, "aria-label": stage,
      ondragover: (event) => { event.preventDefault(); column.classList.add("over"); },
      ondragleave: (event) => { if (!column.contains(event.relatedTarget)) column.classList.remove("over"); },
      ondrop: (event) => { event.preventDefault(); column.classList.remove("over"); const item = items.get(event.dataTransfer.getData("text/plain")); if (item) moveItem(item, stage); },
    }, el("h2", {}, stage, el("b", {}, String(cards.length))),
    el("div", { class: "cards" }, cards.slice(0, limit).map((item) => el("article", { class: "card", draggable: "true", "data-id": item.id,
      ondragstart: (event) => { event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; } },
      el("span", { class: "with-logo" }, logo(item.company, "small"), item.company, ring(item)), el("button", { type: "button", class: "card-open", onclick: () => openItem(item.id) }, item.role || "No title"), el("div", { class: "card-foot" }, el("span", { class: "meta" }, postedLine(item) && el("span", {}, icon("briefcase-business"), postedLine(item)), (item.status !== "To apply" || item.nextDate || !postedLine(item)) && statusLine(item), speed(item) && el("span", {}, icon("circle-check"), `Applied ${speed(item)}`), item.status === "Interviewing" && el("span", {}, icon("list"), roundLine(item) || (daysInStage(item) === null ? "Add the interview rounds" : `Interviewing for ${plural(daysInStage(item), "day")}`)), item.resume && el("span", {}, icon("file-text"), "Resume attached"), isManual(item) && el("span", {}, icon("plus"), "Added manually")), stage === "To apply" && quick(item)))),
    cards.length > limit && button(`Show ${Math.min(20, cards.length - limit)} more`, null, () => { view.more[stage] = limit + 20; drawTracker(); }),
    !cards.length && el("p", { class: "soft none" }, { "To apply": "Save jobs to line them up here.", Applied: "Nothing waiting for a reply.", Interviewing: "Move a job here when they invite you.", Offer: "This is the goal.", Rejected: "None so far." }[stage])));
    return column;
  }));
}
function table(list) {
  const columns = [["company", "Company", (i) => i.company.toLowerCase()], ["role", "Role", (i) => i.role.toLowerCase()], ["status", "Stage", (i) => STAGES.indexOf(i.status)],
    ["posted", "Posted", (i) => +postedOn(i).at || ""], ["applied", "Applied", (i) => i.applied], ["next", "Next step", (i) => (DONE.has(i.status) ? "" : i.nextDate)], ["days", "In this stage", (i) => daysInStage(i) ?? ""], ["updated", "Changed", (i) => i.updatedAt]];
  const [key, way] = view.sort, value = columns.find((c) => c[0] === key)[2];
  list.sort((a, b) => { const x = value(a), y = value(b); if (x === "" || y === "") return (x === "") - (y === ""); return (x > y ? 1 : x < y ? -1 : 0) * way; });
  return el("div", { class: "panel table-wrap" }, el("table", {}, el("thead", {}, el("tr", {}, columns.map(([id, label]) => el("th", { "aria-sort": key === id ? (way > 0 ? "ascending" : "descending") : "none" },
    el("button", { type: "button", onclick: () => { view.sort = [id, key === id ? -way : ["posted", "applied", "updated", "days"].includes(id) ? -1 : 1]; drawTracker(); } }, label))))),
  el("tbody", {}, list.map((item) => el("tr", { onclick: () => openItem(item.id) },
    el("td", {}, el("span", { class: "with-logo" }, logo(item.company, "small"), item.company)), el("td", {}, el("button", { type: "button", class: "link", onclick: (event) => { event.stopPropagation(); openItem(item.id); } }, item.role || "No title")),
    el("td", {}, el("span", { class: "tag " + item.status.toLowerCase().replace(" ", "-") }, item.status)), el("td", {}, postedOn(item).at ? shortDate(postedOn(item).at) : ""), el("td", {}, item.applied ? shortDate(fromDay(item.applied)) : "", speed(item) && el("small", { class: "soft" }, speed(item))),
    el("td", {}, item.nextDate && !DONE.has(item.status) ? el("span", { class: isDue(item) ? "due" : "" }, `${item.next || "Next step"}, ${shortDate(fromDay(item.nextDate))}`) : ""), el("td", {}, daysInStage(item) === null ? "" : plural(daysInStage(item), "day")), el("td", {}, daysAgo(item.updatedAt)))))));
}

// ---- 2f. One application ------------------------------------------------------
export function openItem(id) {
  const dialog = $("item-dialog"), isNew = !id;
  let item = id ? items.get(id) : draft || { id: "own-" + crypto.randomUUID(), manual: true, company: "", role: "", status: "To apply", location: "", url: "", salary: "", recruiter: "", applied: "", next: "", nextDate: "", notes: "", jd: "", jdText: "", createdAt: Date.now(), updatedAt: Date.now() };
  let writing = isNew, doubled = null; // writing: the description box is open
  const draw = () => {
    const fresh = isNew && !items.has(item.id), link = webLink(item.url), text = advertText(item), details = !fresh && text && (item.good ? item : { ...assess(item.role, text), ...(item.fit && { score: item.score, fit: item.fit }) });
    const saved = item.id.startsWith("job-") && item.status === "To apply", mine = !item.id.startsWith("job-"); // saved: from the Jobs page, not applied to yet. mine: you wrote the description
    const note = el("span", { class: "soft", role: "status" }, isNew ? "" : `Changed ${ago(item.updatedAt)}`);
    const keep = (changes) => {
      if (fresh) { draft = item = { ...item, ...changes }; return; }
      if (!item.id.startsWith("job-") && ("role" in changes || "jd" in changes)) Object.assign(changes, scored({ ...item, ...changes }));
      item = update(item, changes); note.textContent = "Saved";
    };
    const field = (key, label, props = {}, tag = "input") => {
      const input = el(tag, { id: "f-" + key, ...props, onchange: () => keep({ [key]: input.value.trim() }) }); input.value = item[key] || "";
      return el("label", { class: props.wide ? "wide" : "" }, label, input);
    };
    const remove = () => { const gone = item; dialog.close(); removeItem(gone.id); toast(saved ? "Unsaved" : "Deleted from your tracker", () => { store(gone); onChange(); drawTracker(); }); };
    const from = isManual(item) ? ["Added manually", siteOf(item) && `link to ${siteOf(item)}`].filter(Boolean).join(", ") : item.id.startsWith("hub-") ? item.source : byHand(item) ? siteOf(item) : item.source && sourceName(item.source);
    dialog.replaceChildren(...[
      el("header", { class: details?.fit ? "scored" : "" }, logo(item.company || "?", "large"), el("div", {}, el("h2", {}, item.role || (fresh ? "Add a job" : "No title")), el("p", { class: "soft" }, [item.company, item.location].filter(Boolean).join(", ")), !fresh && postedLine(item) && el("p", { class: "soft from" }, icon("clock"), [postedLine(item), speed(item) && `applied ${speed(item)}`].filter(Boolean).join(", ")), !fresh && from && el("p", { class: "soft from" }, icon(isManual(item) ? "plus" : "globe"), from)),
        details?.fit && scoreRing(details.score, details.fit, "small"), el("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: () => dialog.close() }, icon("x"))),
      el("div", { class: "stages", role: "group", "aria-label": "Stage" }, STAGES.map((stage) => el("button", { type: "button", "aria-pressed": String(item.status === stage && !item.skipped), onclick: () => { if (fresh) keep(stageChanges(item, stage)); else item = moveItem(item, stage); draw(); } }, stage))),
      !fresh && el("div", { class: "row-btns" }, link && el("a", { class: "btn" + (item.status === "To apply" ? " primary" : ""), href: link, target: "_blank", rel: "noopener noreferrer" }, icon("external-link"), item.status === "To apply" ? "Apply now" : "Open advert"),
        item.status !== "To apply" && button("Ready for a call", "phone", () => openBrief(items.get(item.id)), { class: "btn primary" }),
        item.status === "To apply" && button(item.skipped ? "Put back" : "Skip", item.skipped ? "check" : "eye-off", () => { item = skipItem(item, !item.skipped); dialog.close(); }),
        saved && button("Unsave", "bookmark", remove),
        text && button("Copy advert", "copy", () => copyAdvert(item))),
      !fresh && timeline(item, (changes, done) => { const before = item, top = dialog.scrollTop; item = update(item, changes); draw(); dialog.scrollTop = top; if (done) toast(done, () => { store({ ...before, updatedAt: Date.now() }); item = items.get(item.id); onChange(); drawTracker(); draw(); }); }),
      !fresh && resumeSection(item, () => { item = items.get(item.id); draw(); }),
      el("form", { class: "fields", onsubmit: (event) => { event.preventDefault(); if (fresh) add(); } },
        fresh && describe(),
        (fresh || byHand(item)) && [field("company", "Company", { required: true }), field("role", "Role", { required: true })],
        fresh && [field("url", "Advert link", { type: "url", wide: true, placeholder: "https://" }), field("location", "Location"), field("salary", "Salary")],
        field("next", "Next step", { placeholder: "Follow up, first call, technical round" }), field("nextDate", "Next step date", { type: "date" }), field("applied", "Applied on", { type: "date" }), postedField(),
        !fresh && field("salary", "Salary"), !fresh && field("location", "Location"), field("recruiter", "Contact"), !fresh && field("url", "Advert link", { type: "url", wide: true }),
        field("notes", "Notes", { rows: fresh ? 3 : 5, wide: true, placeholder: "What they asked, who you spoke to, how it went" }, "textarea"),
        byHand(item) && manualSwitch(),
        doubled && el("p", { class: "ask wide" }, `You already track this one: ${doubled.role} at ${doubled.company}, ${doubled.status}.`, button("See it", null, () => { dialog.close(); openItem(doubled.id); })),
        fresh && el("button", { class: "btn primary" }, doubled ? "Add it anyway" : "Add to tracker")),
      details?.fit && whyBox(details),
      byHand(item) && !fresh && text && !details?.fit && el("p", { class: "soft" }, /python/i.test(`${item.role} ${text}`) ? "The fit score appears after the next check." : "No fit score, because the advert doesn’t mention Python."),
      !fresh && mine && (writing ? el("form", { class: "fields", onsubmit: (event) => { event.preventDefault(); writing = false; draw(); } }, describe(), el("button", { class: "btn primary" }, "Done")) : el("p", { class: "describe" }, button(text ? "Edit description" : "Add the job description", text ? "file-text" : "plus", () => { writing = true; draw(); $("f-description").focus(); }))),
      text && !writing && el("details", { class: "advert", open: item.status !== "Rejected" && text.length < 12000 }, el("summary", {}, byHand(item) ? "Job description" : "Saved advert"), advertOf(item, draw)),
      !fresh && el("footer", {}, note, !saved && button("Delete", "trash-2", remove))].filter(Boolean));

    function postedField() {
      const { at, listed } = postedOn(item), input = el("input", { id: "f-posted", type: "date", max: isoDay(), onchange: () => { keep({ posted: input.value, postedListed: false }); if (!fresh) draw(); } }); input.value = at ? isoDay(at) : "";
      return el("label", {}, listed ? "Listed on the job board" : "Posted on", input);
    }
    function manualSwitch() {
      const input = el("input", { type: "checkbox", role: "switch", id: "f-manual", checked: item.manual !== false, onchange: () => { keep({ manual: input.checked }); if (!fresh) draw(); } });
      return el("label", { class: "switch wide" }, input, el("span", {}), "Show that I added this manually");
    }
    /** The description box. Text pasted from a web page keeps its titles and bullets. */
    function describe() {
      let page = null;
      const box = el("textarea", { id: "f-description", rows: 12, placeholder: "Copy the whole advert from the job page and paste it here",
        onpaste: (event) => {
          const html = event.clipboardData?.getData("text/html"); if (box.value.trim()) return;
          const clean = html && fromPage(html), plain = clean ? advertAsText(clean) : event.clipboardData?.getData("text/plain") || ""; if (plain.length < 40) return;
          event.preventDefault(); const top = splitHeader(plain);
          if (top) { for (const key of ["role", "company", "location", "url"]) { const input = $("f-" + key); if (top[key] && !item[key] && input && !input.value) { input.value = top[key]; keep({ [key]: top[key] }); } } }
          box.value = top ? top.rest : plain; page = clean && !top ? { text: box.value, html: clean } : null; write();
        }, onchange: () => write() });
      const write = () => { const value = box.value.trim(); if (value === advertText(item)) return; keep(page && value === page.text.trim() ? { jd: page.html, jdText: "" } : { jd: "", jdText: value }); };
      box.value = text;
      return el("label", { class: "wide" }, "Job description", box);
    }
    function add() {
      if (!item.company || !item.role) return toast("Add the company and role first.");
      const same = twin(item); if (same && doubled?.id !== same.id) { doubled = same; draw(); dialog.querySelector(".ask")?.scrollIntoView({ block: "center" }); return; }
      const now = { ...item, ...scored(item), history: [{ stage: item.status, at: item.status === "Applied" && item.applied ? item.applied : isoDay() }], updatedAt: Date.now() };
      draft = null; store(now); onChange(); drawTracker(); openItem(now.id); toast("Added to your tracker");
    }
  };
  draw(); if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0;
}
/** The saved advert, ready to show, or null when there is none. */
export const advertOf = (item, redraw) => (item.jdText || item.jd ? readable(item.jdText ? tidyText(item.jdText) : advert(item.jd), item.role, redraw) : null);
/** Adverts are reduced to plain tags without attributes by collector/clean.py. The page policy also blocks scripts.
    Backups are files a person can edit, so the same rule is applied again here. */
export function advert(html) {
  const doc = new DOMParser().parseFromString(html, "text/html"), box = el("div", { class: "jd" });
  for (const node of [...doc.body.querySelectorAll("*")]) {
    if (!/^(P|UL|OL|LI|STRONG|EM|H4|BR)$/.test(node.tagName)) node.replaceWith(node.textContent); else for (const { name } of [...node.attributes]) node.removeAttribute(name);
  }
  box.append(...doc.body.childNodes);
  return tidyAdvert(box);
}
/** The same advert as text, for copying and exporting. */
export const advertAsText = (html) => plainText(advert(html).innerHTML);
export function startTracker() {
  for (const node of document.querySelectorAll("[data-layout]")) node.addEventListener("click", () => { view.layout = node.dataset.layout; settings.write("layout", view.layout); drawTracker(); });
  $("tracker-search").addEventListener("input", drawTracker); $("add-job").addEventListener("click", () => openItem());
  $("item-dialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
}
