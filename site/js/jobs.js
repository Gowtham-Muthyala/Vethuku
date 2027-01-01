/* Part 3: the Jobs page. Reads the collected adverts and hands chosen ones to the tracker. */
import { $, DAY, FIT, ago, button, copy, el, emptyBox, icon, isBoard, logo, plural, scoreRing, settings, sourceName, sourceShort, startOfToday, toast } from "./core.js";
import { addFromJob, advert, advertAsText, liveScores, makeMatcher, openItem, removeItem } from "./tracker.js";
import { whyBox } from "./fit.js";
import { saveShared } from "./store.js";
import { readable, shownText } from "./translate.js";

let COUNTRIES = { GB: "UK", IE: "Ireland", DE: "Germany", NL: "Netherlands", JP: "Japan" };
const PINNED = ["GB", "IE", "JP", "DE", "NL"]; // always shown, the others are in the list beside them
export const setCountries = (names) => { if (names) COUNTRIES = names; if (state.country !== "all" && !COUNTRIES[state.country]) state.country = "all"; };
const SELECTS = ["age", "fit", "visa", "from", "sort"], PAGE = 60;
const remembered = settings.read("filters", {});
const state = { jobs: [], country: remembered.country || "all", open: null, asking: null, shown: PAGE, lastVisit: settings.read("lastVisit", null), skipped: settings.read("skipped", {}) };

// ---- 3a. Filtering ------------------------------------------------------------
const when = (job) => new Date(job.posted || job.firstSeen);
/** A job board only knows when it copied the advert, unless the collector found the employer's own date. */
const listed = (job) => job.listed ?? isBoard(job.source);
const isNew = (job) => !state.lastVisit || job.firstSeen > state.lastVisit;
const isSkipped = (job) => [job, ...(job.copies || [])].some((advert) => state.skipped[advert.id]);
/** Separate openings that share a title at one company, this one included. */
const openings = (job) => (job.group ? state.jobs.filter((other) => other.group === job.group) : [job]);
const wide = () => matchMedia("(min-width: 901px)").matches;
export function relink() { const match = makeMatcher(); state.skipped = settings.read("skipped", {}); for (const job of state.jobs) { job.link = match(job); if (job.link.same) liveScores.set(job.link.same.id, job); } }
function matches(job, country = state.country) {
  if (state.company && job.sourceKey !== state.company) return false;
  if (job.link.same || isSkipped(job) !== $("skipped").checked) return false;
  if (country !== "all" && !job.countries.includes(country)) return false;
  if (Date.now() - when(job) > Number($("age").value) * DAY) return false;
  const fit = $("fit").value, visa = $("visa").value;
  if ((fit === "strong" && job.fit !== "strong") || (fit === "good" && job.fit === "stretch")) return false;
  if ((visa === "yes" && job.visa !== "yes") || (visa === "notno" && job.visa === "no")) return false;
  if ($("english").checked && job.language) return false;
  if ($("from").value !== "all" && isBoard(job.source) !== ($("from").value === "board")) return false;
  const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  job.haystack ??= `${job.title} ${job.company} ${job.location} ${job.jd.replace(/<[^>]+>/g, " ")}`.toLowerCase();
  return words.every((word) => job.haystack.includes(word));
}
const dayStamp = (job) => when(job).setHours(0, 0, 0, 0);
function visible() {
  const order = $("sort").value === "fit" ? (a, b) => b.score - a.score || when(b) - when(a) : (a, b) => dayStamp(b) - dayStamp(a) || listed(a) - listed(b) || b.score - a.score; // on one day, real posting dates come before job board listings
  return state.jobs.filter((job) => matches(job)).sort(order);
}
export const newCount = () => state.jobs.filter((job) => isNew(job) && matches(job, "all")).length;
function groupName(job) {
  if ($("sort").value === "fit") return FIT[job.fit];
  const date = when(job), today = startOfToday();
  if (date < today - 30 * DAY) return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  return date >= today ? "Today" : date >= today - DAY ? "Yesterday" : date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

// ---- 3b. List -------------------------------------------------------------------
export function drawJobs() {
  const jobs = visible(), total = (code) => state.jobs.filter((job) => matches(job, code)).length;
  if (!jobs.some((job) => job.id === state.open)) { state.open = wide() && jobs[0] ? jobs[0].id : null; state.asking = null; }
  $("nav-jobs").textContent = total("all") || "";
  $("one-company").hidden = !state.company;
  if (state.company) $("one-company").replaceChildren(`Only ${onlyName()}`, icon("x"));
  const others = Object.keys(COUNTRIES).filter((code) => !PINNED.includes(code)).map((code) => [code, total(code)]).filter(([code, n]) => n || code === state.country).sort((a, b) => b[1] - a[1]), other = others.some(([code]) => code === state.country);
  const more = others.length > 0 && el("select", { "aria-label": "More countries", class: other ? "on" : "", onchange: () => { state.country = more.value || "all"; restart(); } }, el("option", { value: "" }, `More countries (${others.length})`), others.map(([code, n]) => el("option", { value: code }, `${COUNTRIES[code]} (${n})`)));
  if (more) more.value = other ? state.country : "";
  $("countries").replaceChildren(...["all", ...PINNED].map((code) => el("button", { type: "button", "aria-pressed": String(state.country === code), onclick: () => { state.country = code; restart(); } },
    code === "all" ? "All" : COUNTRIES[code], el("b", {}, String(total(code))))), ...(more ? [more] : []));
  const nodes = []; let group;
  for (const job of jobs.slice(0, state.shown)) {
    if (groupName(job) !== group) nodes.push(el("h2", {}, group = groupName(job)));
    nodes.push(el("button", { type: "button", class: "row" + (isNew(job) ? " fresh" : ""), "aria-current": String(job.id === state.open), "data-id": job.id, onclick: () => openJob(job.id) },
      logo(job.company), el("span", { class: "row-text" }, el("strong", {}, job.title), el("span", { class: "soft" }, job.company), el("span", { class: "soft" }, job.location), tags(job)), scoreRing(job.score, job.fit, "small")));
  }
  if (jobs.length > state.shown) nodes.push(button(`Show more (${jobs.length - state.shown} left)`, null, () => { state.shown += PAGE; drawJobs(); }, { class: "btn more" }));
  $("list").replaceChildren(...[state.jobs.length > 0 && tally(jobs.length), ...(nodes.length ? nodes : [nothing()])].filter(Boolean));
  drawDetail();
  settings.write("filters", { country: state.country, english: $("english").checked, ...Object.fromEntries(SELECTS.map((id) => [id, $(id).value])) });
}
const tags = (job) => el("span", { class: "tags" }, el("span", { class: "tag " + job.fit }, FIT[job.fit]), job.visa === "yes" && el("span", { class: "tag yes" }, "Sponsorship"),
  job.visa === "no" && el("span", { class: "tag no" }, "No sponsorship"), job.language && el("span", { class: "tag no" }, `Needs ${job.language}`), listed(job) && el("span", { class: "tag" }, "May be older"), job.link.similar && el("span", { class: "tag" }, "Similar in tracker"), job.group && el("span", { class: "tag" }, `Opening ${openings(job).indexOf(job) + 1} of ${openings(job).length}`), el("span", { class: "from" }, icon("globe"), sourceShort(job.source)));
function nothing() {
  if (!state.jobs.length) return emptyBox("No jobs collected yet", "The first automatic check fills this page. Choose Check now to start one, then refresh in a few minutes.");
  if ($("skipped").checked) return emptyBox("Nothing skipped here", "Jobs you skip wait here in case you change your mind.");
  return emptyBox("You’re all caught up", "No more jobs match these filters. Widen them, or come back after the next check.", button("Clear filters", null, () => clearFilters()));
}
/** Used by the Sources list: every open job of one company, whatever the other filters were. */
export function showCompany(key) {
  $("skipped").checked = false; clearFilters(key);
}
/** Opens one job from a link, widening the filters if they hide it. */
export function showJob(id) {
  const job = state.jobs.find((one) => one.id === id || one.copies?.some((copy) => copy.id === id));
  if (!job || job.link.same) return false;
  if (!matches(job)) { $("skipped").checked = isSkipped(job); clearFilters(); }
  state.shown = Math.max(state.shown, visible().indexOf(job) + 1); openJob(job.id); drawJobs();
  document.querySelector(".row[aria-current=true]")?.scrollIntoView({ block: "center" });
  return true;
}
function clearFilters(company = null) {
  $("search").value = ""; $("age").value = "999"; for (const id of ["fit", "visa", "from"]) $(id).value = "all";
  $("english").checked = false; state.country = "all"; state.company = company; restart();
}
/** How many jobs were collected in total, and where the ones not in this list went. */
function tally(shown) {
  const all = state.jobs.length, tracked = state.jobs.filter((job) => job.link.same).length, skipped = state.jobs.filter((job) => !job.link.same && isSkipped(job)).length;
  const filtered = ($("skipped").checked ? skipped : all - tracked - skipped) - shown;
  const rest = [filtered && `${filtered} hidden by filters`, tracked && `${tracked} in your tracker`, skipped && !$("skipped").checked && `${skipped} skipped`].filter(Boolean);
  return el("div", { class: "tally" }, el("p", {}, el("strong", {}, `Showing ${shown} of ${plural(all, "job")}`), rest.length > 0 && el("span", { class: "soft" }, rest.join(", "))),
    filtered > 0 && el("button", { type: "button", class: "link", onclick: () => clearFilters() }, "Clear filters"));
}
function onlyName() { const job = state.jobs.find((one) => one.sourceKey === state.company); return !job ? "one company" : isBoard(job.source) ? sourceName(job.source) : job.source === "finder" ? "more employers" : job.company; }
function restart() { state.shown = PAGE; drawJobs(); $("list").scrollTop = 0; }

// ---- 3c. Advert -----------------------------------------------------------------
function openJob(id) {
  state.open = id; state.asking = null; document.body.classList.add("reading");
  for (const row of document.querySelectorAll(".row")) row.setAttribute("aria-current", String(row.dataset.id === id));
  drawDetail(); $("detail").scrollTop = 0; if (!wide()) $("detail").focus();
}
export const closeJob = () => { document.body.classList.remove("reading"); };
const current = () => state.jobs.find((job) => job.id === state.open);
/** After a decision, move straight to the next advert in the list. */
function decide(job, action) {
  const jobs = visible(), next = jobs[jobs.indexOf(job) + 1] || jobs[jobs.indexOf(job) - 1];
  action(); state.open = wide() ? next?.id ?? null : null; state.asking = null; if (!wide()) closeJob();
  drawJobs(); $("detail").scrollTop = 0; document.querySelector(".row[aria-current=true]")?.scrollIntoView({ block: "nearest" });
}
function track(job, status) {
  decide(job, () => { addFromJob(job, status); });
  toast(status === "Applied" ? "Added to Applied. Reminder set for next week." : "Saved to your tracker", () => { removeItem("job-" + job.id); state.open = job.id; drawJobs(); });
}
function skip(job, on = true) {
  const set = (value) => { if (value) state.skipped[job.id] = Date.now(); else for (const advert of [job, ...(job.copies || [])]) delete state.skipped[advert.id]; settings.write("skipped", state.skipped); saveShared(); };
  decide(job, () => set(on)); toast(on ? "Skipped" : "Back in your list", () => { set(!on); state.open = job.id; drawJobs(); });
}
function apply(job) { state.asking = job.id; setTimeout(drawDetail, 300); }
function drawDetail() {
  const job = current(), box = $("detail");
  if (!job) { closeJob(); return box.replaceChildren(); }
  const skipped = isSkipped(job), same = openings(job), others = same.filter((other) => other !== job && matches(other));
  box.replaceChildren(...[
    el("button", { type: "button", class: "btn back", onclick: closeJob }, icon("chevron-left"), "All jobs"),
    el("header", { class: "job-head" }, logo(job.company, "large"), el("div", {}, el("h2", {}, job.title), el("p", {}, job.company)), scoreRing(job.score, job.fit)),
    el("ul", { class: "facts" }, el("li", {}, icon("map-pin"), job.location), el("li", {}, icon("clock"), job.posted ? `${listed(job) ? `Listed on ${sourceName(job.source)}` : "Posted"} ${ago(when(job))}` : `Found ${ago(when(job))}`),
      job.workplace && el("li", {}, icon("briefcase-business"), job.workplace), job.salary && el("li", {}, icon("banknote"), job.salary),
      el("li", {}, icon("globe"), el("a", { href: job.url, target: "_blank", rel: "noopener noreferrer" }, sourceName(job.source)))),
    el("div", { class: "actions" }, el("a", { class: "btn primary big", id: "apply", href: job.apply, target: "_blank", rel: "noopener noreferrer", onclick: () => apply(job) }, "Apply now", icon("external-link")),
      button("Save", "bookmark", () => track(job, "To apply")), skipped ? button("Put back", "check", () => skip(job, false)) : button("Skip", "eye-off", () => skip(job)),
      button("Copy advert", "copy", () => copy(`${job.title}\n${job.company}\n${job.location}\n${job.url}\n\n${shownText(advertAsText(job.jd))}`))),
    state.asking === job.id && el("div", { class: "ask", role: "status" }, el("strong", {}, "Did you apply?"), button("Yes, track it", "check", () => track(job, "Applied"), { class: "btn primary" }), button("Yes, and attach resume", "paperclip", () => { track(job, "Applied"); openItem("job-" + job.id); $("resume-part")?.scrollIntoView({ block: "center" }); }), button("Not yet", null, () => { state.asking = null; drawDetail(); })),
    job.link.similar && el("p", { class: "ask" }, `You already have this title at ${job.company}: ${job.link.similar.status}. This looks like a separate advert.`, button("See it", null, () => openItem(job.link.similar.id))),
    same.length > 1 && el("p", { class: "ask" }, `${job.company} has ${same.length} separate openings with this title. This is number ${same.indexOf(job) + 1}.`, others.length > 0 && button("See the next one", null, () => openJob((others.find((other) => same.indexOf(other) > same.indexOf(job)) || others[0]).id))),
    whyBox(job),
    listed(job) && el("p", { class: "ask" }, "The employer may have posted this earlier. The job board only says when it listed the advert."),
    job.partial && el("p", { class: "ask" }, "This source only shares a short extract. Open the original for the full advert."),
    ...readable(advert(job.jd), job.title, drawDetail),
    job.ref.length < 60 && el("p", { class: "soft foot" }, `Reference ${job.ref}`)].filter(Boolean));
}

// ---- 3d. Start --------------------------------------------------------------------
export function startJobs(jobs) {
  state.jobs = jobs; for (const id of SELECTS) if (remembered[id]) $(id).value = remembered[id];
  if (remembered.english === false) $("english").checked = false;
  for (const id of [...SELECTS, "english", "skipped"]) $(id).addEventListener("change", restart);
  let typing; $("search").addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(restart, 150); });
  $("filter-toggle").addEventListener("click", () => { const open = $("filters").classList.toggle("open"); $("filter-toggle").setAttribute("aria-expanded", String(open)); });
  $("one-company").addEventListener("click", () => { state.company = null; restart(); });
  relink();
}
export function jobKeys(event) {
  const job = current(), key = event.key.toLowerCase();
  if (key === "/") { event.preventDefault(); $("search").focus(); }
  else if (key === "j" || key === "k") {
    const rows = [...document.querySelectorAll(".row")], at = rows.findIndex((row) => row.dataset.id === state.open), row = rows[at + (key === "j" ? 1 : -1)];
    if (row) { openJob(row.dataset.id); row.scrollIntoView({ block: "nearest" }); }
  } else if (job && key === "s") track(job, "To apply"); else if (job && key === "x") skip(job, !state.skipped[job.id]); else if (job && key === "a") $("apply").click(); else if (key === "escape") closeJob();
}
export const visitSummary = () => { const n = newCount(); return !state.lastVisit ? `${plural(n, "matching job")} to review` : n ? `${plural(n, "new job")} since your last visit` : "Nothing new since your last visit"; };
