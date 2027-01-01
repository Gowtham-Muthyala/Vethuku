/* Part 2: the application tracker. Everything here stays in this browser. */
import { $, DAY, ago, button, companyKey, copy, daysAgo, download, el, emptyBox, fromDay, icon, isoDay, logo, plainText, plural, scoreRing, settings, shortDate, sourceName, startOfToday, tidy, toast, webLink } from "./core.js";
import { tidyAdvert, tidyText } from "./format.js";
import { openBrief, resumeSection, resumesForBackup, resumesFromBackup } from "./resumes.js";
import { database, saveShared } from "./store.js";
import { daysInStage, moved, roundLine, timeline } from "./timeline.js";
import { readable, shownText } from "./translate.js";

export const STAGES = ["To apply", "Applied", "Interviewing", "Offer", "Rejected"];
const DONE = new Set(["Offer", "Rejected"]);
const items = new Map();
export const liveScores = new Map(); // tracked job id to its advert, for jobs saved before scores were kept
const view = { layout: settings.read("layout", "board"), filter: "all", sort: ["updated", -1], more: {} };
let onChange = () => {};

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

/** Attaches a stored resume to a job, or takes it off. */
export function setResume(item, resume, quiet = false) { return update(items.get(item.id) || item, { resume: resume || undefined }, { quiet }); }
const lacksResume = (item) => !item.resume && (item.status === "Applied" || item.status === "Interviewing");

/** Moving to Applied fills in today's date and a reminder one week later, unless they are already set. */
function stageChanges(item, status) {
  const changes = { status };
  if (status === "Applied" && !item.applied) Object.assign(changes, { applied: isoDay(), next: item.next || "Follow up", nextDate: item.nextDate || isoDay(new Date(Date.now() + 7 * DAY)) });
  if (status === "Rejected") Object.assign(changes, { next: "", nextDate: "" });
  return changes;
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
  const blank = { id: "job-" + job.id, jobId: job.id, ref: job.ref, company: job.company, role: job.title, location: job.location, source: job.source, score: job.score, fit: job.fit, url: job.apply, salary: job.salary || "",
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
  for (const item of wanted) { const had = items.get(item.id) || {}; for (const key of ["resume", "history", "rounds", "roundsTotal"]) if (had[key] && !item[key]) item[key] = had[key]; items.set(item.id, item); } // the Hub knows nothing about these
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
  const rows = [["Company", "Role", "Stage", "Applied", "Days in stage", "Interviews", "Next step", "Next date", "Location", "Salary", "Contact", "Source", "Resume", "Link", "Notes"],
    ...allItems().map((i) => [i.company, i.role, i.status, i.applied, daysInStage(i), roundLine(i), i.next, i.nextDate, i.location, i.salary, i.recruiter, i.source && !i.id.startsWith("hub-") ? sourceName(i.source) : i.source, i.resume?.name, i.url, i.notes])];
  download(`job-tracker-${isoDay()}.csv`, "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n"), "text/csv");
}
export function exportHub() {
  const jobs = allItems().filter((item) => item.status === "To apply" && !item.id.startsWith("hub-"));
  if (!jobs.length) return toast("There are no new To apply jobs to send.");
  download(`found_jobs_${isoDay()}.json`, JSON.stringify(jobs.map((i) => ({ company: i.company, role: i.role, location: i.location, url: i.url, source: i.source ? sourceName(i.source) : "Vethuku", dateFound: isoDay(new Date(i.createdAt)), jd: advertText(i) })), null, 1));
}
const advertText = (item) => item.jdText ? plainText(tidyText(item.jdText).innerHTML) : advertAsText(item.jd || "");

// ---- 2d. Progress -----------------------------------------------------------
export function appliedThisWeek() {
  const today = new Date(startOfToday()), monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return allItems().filter((item) => item.applied && fromDay(item.applied) >= monday && fromDay(item.applied) <= today).length;
}
const isDue = (item) => !DONE.has(item.status) && item.nextDate && fromDay(item.nextDate) <= startOfToday();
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
    if (view.filter === "due" && !isDue(item)) return false;
    if (view.filter === "bare" && !lacksResume(item)) return false;
    if (view.layout === "table" && STAGES.includes(view.filter) && item.status !== view.filter) return false;
    const text = `${item.company} ${item.role} ${item.location} ${item.recruiter} ${item.notes} ${item.resume?.name || ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
export function drawTracker() {
  const every = allItems(), count = (stage) => every.filter((item) => item.status === stage).length;
  $("tracker-summary").textContent = every.length ? `${count("Applied")} waiting for a reply, ${count("Interviewing")} interviewing, ${count("Rejected")} rejected` : "";
  for (const node of document.querySelectorAll("[data-layout]")) node.setAttribute("aria-pressed", String(node.dataset.layout === view.layout));
  const chips = [["all", "All", every.length], ["due", "Needs action", dueCount()], ["bare", "No resume", every.filter(lacksResume).length], ...(view.layout === "table" ? STAGES.map((stage) => [stage, stage, count(stage)]) : [])];
  if (!chips.some(([key]) => key === view.filter)) view.filter = "all";
  $("tracker-chips").replaceChildren(...(every.length ? chips : []).map(([key, label, n]) => el("button", { type: "button", "aria-pressed": String(view.filter === key), onclick: () => { view.filter = key; drawTracker(); } }, label, el("b", {}, String(n)))));
  if ($("page-tracker").hidden) return;
  const list = visible();
  if (!every.length) return $("tracker-body").replaceChildren(emptyBox("Your tracker is empty", "Save a job from the Jobs page, or bring in the list from your Job Hunt Hub.", el("p", { class: "row-btns" }, button("Bring in my Hub", "upload", () => $("data-dialog").showModal(), { class: "btn primary" }), button("Add a job", "plus", () => openItem()))));
  $("tracker-body").replaceChildren(list.length || view.layout === "board" ? (view.layout === "board" ? board(list) : table(list)) : emptyBox("Nothing matches", "Try another word or choose All."));
}
const ring = (item) => { const from = item.fit ? item : liveScores.get(item.id); return from ? scoreRing(from.score, from.fit, "small") : ""; };
function board(list) {
  return el("div", { class: "board" }, STAGES.map((stage) => {
    const cards = list.filter((item) => item.status === stage).sort((a, b) => (isDue(b) - isDue(a)) || b.updatedAt - a.updatedAt), limit = view.more[stage] || 20;
    const column = el("section", { class: "column", "data-stage": stage, "aria-label": stage,
      ondragover: (event) => { event.preventDefault(); column.classList.add("over"); },
      ondragleave: (event) => { if (!column.contains(event.relatedTarget)) column.classList.remove("over"); },
      ondrop: (event) => { event.preventDefault(); column.classList.remove("over"); const item = items.get(event.dataTransfer.getData("text/plain")); if (item) moveItem(item, stage); },
    }, el("h2", {}, stage, el("b", {}, String(cards.length))),
    el("div", { class: "cards" }, cards.slice(0, limit).map((item) => el("button", { type: "button", class: "card", draggable: "true", onclick: () => openItem(item.id),
      ondragstart: (event) => { event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; } },
      el("span", { class: "with-logo" }, logo(item.company, "small"), item.company, ring(item)), el("strong", {}, item.role || "No title"), el("span", { class: "meta" }, statusLine(item), item.status === "Interviewing" && el("span", {}, icon("list"), roundLine(item) || (daysInStage(item) === null ? "Add the interview rounds" : `Interviewing for ${plural(daysInStage(item), "day")}`)), item.resume && el("span", {}, icon("file-text"), "Resume attached")))),
    cards.length > limit && button(`Show ${Math.min(20, cards.length - limit)} more`, null, () => { view.more[stage] = limit + 20; drawTracker(); }),
    !cards.length && el("p", { class: "soft none" }, { "To apply": "Save jobs to line them up here.", Applied: "Nothing waiting for a reply.", Interviewing: "Move a job here when they invite you.", Offer: "This is the goal.", Rejected: "None so far." }[stage])));
    return column;
  }));
}
function table(list) {
  const columns = [["company", "Company", (i) => i.company.toLowerCase()], ["role", "Role", (i) => i.role.toLowerCase()], ["status", "Stage", (i) => STAGES.indexOf(i.status)],
    ["applied", "Applied", (i) => i.applied], ["next", "Next step", (i) => (DONE.has(i.status) ? "" : i.nextDate)], ["days", "In this stage", (i) => daysInStage(i) ?? ""], ["updated", "Changed", (i) => i.updatedAt]];
  const [key, way] = view.sort, value = columns.find((c) => c[0] === key)[2];
  list.sort((a, b) => { const x = value(a), y = value(b); if (x === "" || y === "") return (x === "") - (y === ""); return (x > y ? 1 : x < y ? -1 : 0) * way; });
  return el("div", { class: "panel table-wrap" }, el("table", {}, el("thead", {}, el("tr", {}, columns.map(([id, label]) => el("th", { "aria-sort": key === id ? (way > 0 ? "ascending" : "descending") : "none" },
    el("button", { type: "button", onclick: () => { view.sort = [id, key === id ? -way : ["applied", "updated", "days"].includes(id) ? -1 : 1]; drawTracker(); } }, label))))),
  el("tbody", {}, list.map((item) => el("tr", { onclick: () => openItem(item.id) },
    el("td", {}, el("span", { class: "with-logo" }, logo(item.company, "small"), item.company)), el("td", {}, el("button", { type: "button", class: "link", onclick: (event) => { event.stopPropagation(); openItem(item.id); } }, item.role || "No title")),
    el("td", {}, el("span", { class: "tag " + item.status.toLowerCase().replace(" ", "-") }, item.status)), el("td", {}, item.applied ? shortDate(fromDay(item.applied)) : ""),
    el("td", {}, item.nextDate && !DONE.has(item.status) ? el("span", { class: isDue(item) ? "due" : "" }, `${item.next || "Next step"}, ${shortDate(fromDay(item.nextDate))}`) : ""), el("td", {}, daysInStage(item) === null ? "" : plural(daysInStage(item), "day")), el("td", {}, daysAgo(item.updatedAt)))))));
}

// ---- 2f. One application ------------------------------------------------------
export function openItem(id) {
  const dialog = $("item-dialog");
  let item = id ? items.get(id) : { id: "own-" + crypto.randomUUID(), company: "", role: "", status: "To apply", location: "", url: "", salary: "", recruiter: "", applied: "", next: "", nextDate: "", notes: "", jd: "", createdAt: Date.now(), updatedAt: Date.now() };
  const isNew = !id;
  const draw = () => {
    const link = webLink(item.url), text = advertText(item);
    const save = (key, value) => { if (isNew && !items.has(item.id)) item = { ...item, [key]: value }; else { item = update(item, { [key]: value }); note.textContent = "Saved"; } };
    const field = (key, label, props = {}, tag = "input") => {
      const input = el(tag, { id: "f-" + key, ...props, onchange: () => save(key, input.value.trim()) }); input.value = item[key] || "";
      return el("label", { class: props.wide ? "wide" : "" }, label, input);
    };
    const note = el("span", { class: "soft", role: "status" }, isNew ? "" : `Changed ${ago(item.updatedAt)}`);
    const fresh = isNew && !items.has(item.id), saved = item.id.startsWith("job-") && item.status === "To apply"; // saved from the Jobs page, not applied to yet
    const remove = () => { const gone = item; dialog.close(); removeItem(gone.id); toast(saved ? "Unsaved" : "Deleted from your tracker", () => { store(gone); onChange(); drawTracker(); }); };
    dialog.replaceChildren(
      el("header", {}, logo(item.company || "?", "large"), el("div", {}, el("h2", {}, item.role || (fresh ? "Add a job" : "No title")), el("p", { class: "soft" }, [item.company, item.location].filter(Boolean).join(", ")), item.source && el("p", { class: "soft from" }, icon("globe"), item.id.startsWith("hub-") ? item.source : sourceName(item.source))),
        el("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: () => dialog.close() }, icon("x"))),
      el("div", { class: "stages", role: "group", "aria-label": "Stage" }, STAGES.map((stage) => el("button", { type: "button", "aria-pressed": String(item.status === stage), onclick: () => { item = fresh ? { ...item, ...stageChanges(item, stage) } : moveItem(item, stage); draw(); } }, stage))),
      !fresh && el("div", { class: "row-btns" }, link && el("a", { class: "btn" + (item.status === "To apply" ? " primary" : ""), href: link, target: "_blank", rel: "noopener noreferrer" }, icon("external-link"), item.status === "To apply" ? "Apply now" : "Open advert"),
        item.status !== "To apply" && button("Ready for a call", "phone", () => openBrief(items.get(item.id)), { class: "btn primary" }),
        saved && button("Unsave", "bookmark", remove),
        text && button("Copy advert", "copy", () => copy(`${item.role}\n${item.company}\n${item.location}\n${item.url}\n\n${shownText(text)}`))),
      !fresh && timeline(item, (changes, done) => { const before = item, top = dialog.scrollTop; item = update(item, changes); draw(); dialog.scrollTop = top; if (done) toast(done, () => { store({ ...before, updatedAt: Date.now() }); item = items.get(item.id); onChange(); drawTracker(); draw(); }); }),
      !fresh && resumeSection(item, () => { item = items.get(item.id); draw(); }),
      el("form", { class: "fields", onsubmit: (event) => { event.preventDefault(); if (!fresh) return; if (!item.company || !item.role) return toast("Add the company and role first."); item.updatedAt = Date.now(); store(item); onChange(); drawTracker(); dialog.close(); toast("Added to your tracker"); } },
        fresh || item.id.startsWith("own-") ? [field("company", "Company", { required: true }), field("role", "Role", { required: true })] : null,
        field("next", "Next step", { placeholder: "Follow up, first call, technical round" }), field("nextDate", "Next step date", { type: "date" }),
        field("applied", "Applied on", { type: "date" }), field("salary", "Salary"), field("location", "Location"), field("recruiter", "Contact"),
        field("url", "Advert link", { type: "url", wide: true }), field("notes", "Notes", { rows: 5, wide: true, placeholder: "What they asked, who you spoke to, how it went" }, "textarea"),
        fresh && el("button", { class: "btn primary" }, "Add to tracker")),
      text && el("details", { class: "advert", open: item.status !== "Rejected" && text.length < 12000 }, el("summary", {}, "Saved advert"), advertOf(item, draw)),
      !fresh && el("footer", {}, note, !saved && button("Delete", "trash-2", remove)));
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
