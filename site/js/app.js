/* Part 4: start-up, page switching, dialogs. */
import { $, DAY, ago, el, icon, logo, plural, setLogos, setTheme, settings, toast, webLink } from "./core.js";
import { appliedThisWeek, allItems, drawTracker, dueCount, exportBackup, exportCsv, exportHub, importData, keepPosted, loadTracker, reloadTracker, startTracker } from "./tracker.js";
import { drawResumes, loadResumes, reloadResumes, startResumes } from "./resumes.js";
import { drawDaily, tickDaily } from "./daily.js";
import { addEarlier, loadShared, makeVault, onOutsideChange, saveShared } from "./store.js";
import { setRules } from "./fit.js";
import { startSync, syncLine, syncNow, syncState } from "./sync.js";
import { signIn, signOut } from "./lock.js";
import { closeJob, drawJobs, jobKeys, newCount, relink, showCompany, showJob, startJobs, visitSummary, setCountries } from "./jobs.js";

const PAGES = ["jobs", "tracker", "resumes", "daily"];
let meta = { jobs: [], sources: [] };

function go(page) {
  document.body.dataset.page = page; closeJob();
  for (const name of PAGES) $("page-" + name).hidden = name !== page;
  for (const node of document.querySelectorAll("[data-go]")) node.toggleAttribute("aria-current", node.dataset.go === page);
  if (location.hash.slice(1) !== page) history.replaceState(null, "", "#" + page);
  if (page === "tracker") drawTracker(); else if (page === "resumes") drawResumes(); else if (page === "daily") drawDaily(); else drawJobs();
}
function drawGoal() {
  const goal = settings.read("goal", 20), done = appliedThisWeek();
  $("goal-count").textContent = `${done} of ${goal}`; $("goal-text").textContent = done >= goal ? "applied this week. Goal met" : "applied this week";
  $("goal-blocks").replaceChildren(...Array.from({ length: goal }, (_, n) => el("i", { class: n < done ? "on" : "" })));
  $("nav-tracker").textContent = dueCount() || ""; $("nav-tracker").title = dueCount() ? `${plural(dueCount(), "job")} needing action` : "";
}
function drawSources() {
  const open = new Map(); for (const job of meta.jobs) open.set(job.sourceKey, (open.get(job.sourceKey) || 0) + 1);
  const name = (s) => el("span", { class: "with-logo" }, logo(s.name, "small"), el("span", {}, s.name, (s.problem || s.why) && el("small", {}, s.problem || s.why)));
  const outside = (url, label, text) => webLink(url) && el("a", { class: text ? "place" : "icon-btn", href: url, target: "_blank", rel: "noopener noreferrer", title: label, "aria-label": label }, text || icon("external-link"));
  const site = (s) => outside(s.url, `Open the career site: ${s.name}`);
  const group = (title, note, rows) => rows.length > 0 && el("section", {}, el("h3", {}, `${title} (${rows.length})`), el("p", { class: "soft" }, note), el("ul", { class: "sources" }, rows));
  const working = meta.sources.filter((s) => s.ok), failed = meta.sources.filter((s) => !s.ok), some = working.filter((s) => open.get(s.key)).sort((x, y) => open.get(y.key) - open.get(x.key));
  $("sources-note").textContent = !meta.sources.length ? "No check has finished yet." : `${working.length} of ${meta.sources.length} sources answered in the last check.`;
  $("sources-list").replaceChildren(...[
    group("Job platforms to search yourself", "These don’t allow or offer automatic reading. Each link opens a Python search there. Use Add a job to bring one here.", (meta.platforms || []).map((s) => el("li", { class: "platform" }, name(s), el("span", { class: "places" }, s.links.map(([place, url]) => outside(url, `Search ${s.name} for Python, ${place}`, place)))))),
    group("Ready to connect", "These give free keys for job searches. Add the key on GitHub as the README explains, and they join the next check.", (meta.waiting || []).map((s) => el("li", {}, name(s), outside(s.url, `Get a free key from ${s.name}`, "Get a free key")))),
    group("Need attention", "These didn’t answer. Any jobs found earlier stay on the site.", failed.map((s) => el("li", {}, name(s), el("span", { class: "due" }, /slow down/.test(s.problem) ? "Busy" : "No answer"), site(s)))),
    group("With matching jobs", "Choose one to see all its open jobs, or the icon to open its career site.", some.map((s) => el("li", {}, el("button", { type: "button", onclick: () => { $("sources-dialog").close(); go("jobs"); showCompany(s.key); } }, name(s), el("b", {}, String(open.get(s.key)))), site(s)))),
    group("Nothing suitable right now", "Checked and working, with no open job in your countries that mentions Python.", working.filter((s) => !open.get(s.key)).map((s) => el("li", {}, name(s), site(s)))),
    group("Employers to check yourself", "These career sites can’t be read automatically, so search them directly.", (meta.byHand || []).map((s) => el("li", {}, name(s), site(s)))),
  ].filter(Boolean));
}
function drawBackupNote() {
  const last = settings.read("backup", null);
  $("backup-note").textContent = `A backup is one file with everything in it. It isn’t locked, so keep it somewhere private. ${last ? `Last backup: ${ago(last)}.` : "You haven’t made one yet."}`;
}
/** When the jobs were last checked: in the side bar, and under the heading where there is no side bar. */
function drawChecked() {
  const at = new Date(meta.updated); if (Number.isNaN(+at)) return;
  const text = `Checked ${ago(at)}`; $("checked").textContent = text; $("checked-small").textContent = syncState().state === "off" ? text : `${text}. ${syncLine()}`;
}
/** Where the tracker and resumes are kept, in the side bar and in Settings. */
function drawSync() {
  drawChecked(); const now = syncState(), trouble = now.state === "error" || now.state === "locked" || now.locked > 0;
  $("sync-line").textContent = syncLine(); $("sync-line").className = trouble ? "due" : ""; $("sync-now").hidden = now.state === "off"; $("sync-setup").hidden = now.state !== "off"; $("earlier").hidden = !(now.state === "locked" || now.locked);
  $("sync-note").textContent = now.state === "off" ? "Sync isn’t set up yet, so your tracker and resumes are only on this device." : now.text || `${syncLine()}. Sign in on any device and everything is there.`;
  if (now.locked) $("sync-note").textContent += ` ${plural(now.locked, "record")} on this device ${now.locked === 1 ? "is" : "are"} locked with an earlier code.`;
}
async function reload() { await loadShared(); await Promise.all([reloadTracker(), reloadResumes()]); drawGoal(); if (document.body.dataset.page === "jobs") drawJobs(); }
function drawAlertsNote() {
  $("alerts-note").textContent = { on: "On. Each new strong match is emailed once to your sign-in email. To pause, choose the button, then Run workflow with off.",
    paused: "Paused. To start again, choose the button, then Run workflow with on." }[meta.alerts] || "Not started yet. Add the ALERT_APP_PASSWORD secret on GitHub, and alerts start by themselves at the next check.";
  $("alerts-change").hidden = !["on", "paused"].includes(meta.alerts) || !$("alerts-change").href;
}
function drawThemes() { for (const node of document.querySelectorAll("[data-theme-choice]")) node.setAttribute("aria-pressed", String(node.dataset.themeChoice === settings.read("theme", "auto"))); }
function wire() {
  for (const node of document.querySelectorAll("[data-theme-choice]")) node.addEventListener("click", () => { setTheme(node.dataset.themeChoice); drawThemes(); });
  startTracker(); startResumes();
  for (const node of document.querySelectorAll("[data-go]")) node.addEventListener("click", () => go(node.dataset.go));
  for (const node of document.querySelectorAll("[data-open]")) node.addEventListener("click", () => {
    for (const open of document.querySelectorAll("dialog[open]")) open.close();
    if (node.dataset.open === "sources-dialog") drawSources(); else { drawThemes(); drawSync(); drawBackupNote(); drawAlertsNote(); $("goal-input").value = settings.read("goal", 20); }
    $(node.dataset.open).showModal();
  });
  for (const dialog of document.querySelectorAll(".modal")) dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  for (const node of document.querySelectorAll("[data-signout]")) node.addEventListener("click", signOut);
  $("import").addEventListener("change", async (event) => {
    const file = event.target.files[0]; event.target.value = ""; if (!file) return;
    try {
      const { read, added } = await importData(await file.text());
      $("import-note").textContent = `Read ${plural(read, "job")}. ${added === read ? "All are now in your tracker." : `${added} added or updated, the rest were already up to date.`}`; drawJobs();
      navigator.storage?.persist?.();
    } catch { $("import-note").textContent = "That file isn’t a Job Hunt Hub data.json or a backup from this page."; }
  });
  $("export-backup").addEventListener("click", async () => { await exportBackup(); drawBackupNote(); }); $("export-csv").addEventListener("click", exportCsv); $("export-hub").addEventListener("click", exportHub);
  $("goal-input").addEventListener("change", (event) => { const goal = Math.min(60, Math.max(1, Math.round(event.target.valueAsNumber) || 20)); event.target.value = goal; settings.write("goal", goal); saveShared(); drawGoal(); });
  $("sync-now").addEventListener("click", syncNow);
  $("earlier").addEventListener("submit", async (event) => { event.preventDefault(); const send = event.target.querySelector("button"); send.disabled = true; addEarlier(await makeVault($("earlier-email").value, $("earlier-code").value)); event.target.reset(); send.disabled = false; await reload(); syncNow(); });
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]") || event.target.matches("input, select, textarea") || document.body.dataset.page !== "jobs") return;
    jobKeys(event);
  });
  addEventListener("hashchange", () => { if (PAGES.includes(location.hash.slice(1))) go(location.hash.slice(1)); });
}
async function start() {
  const data = await signIn(); // nothing below runs, and no tracker data is read, until this succeeds
  const failed = !data, wanted = location.hash.match(/^#job-([0-9a-f]{12})$/)?.[1]; if (data) meta = data; setRules(meta.rules); setCountries(meta.countries); // the link in an alert email
  for (const node of document.querySelectorAll("[data-private]")) node.hidden = false;
  await loadShared().catch(() => {}); wire(); await loadTracker(() => { relink(); drawGoal(); }); await loadResumes();
  setLogos(meta.logos); startJobs(meta.jobs); drawGoal(); go(PAGES.find((page) => location.hash === `#${page}`) || "jobs"); setInterval(tickDaily, 20_000); addEventListener("visibilitychange", tickDaily); if (wanted && !showJob(wanted)) toast("That job is no longer in the list. It may be closed, or already in your tracker.");
  if (failed) { $("headline").textContent = "The job list didn’t load"; $("checked").textContent = $("checked-small").textContent = "Refresh the page, or look at the latest run in GitHub Actions."; return; }
  onOutsideChange(reload); startSync(meta.sync, () => { drawSync(); if (syncState().state === "done") keepPosted().catch(() => {}); }); if (syncState().state === "off") keepPosted().catch(() => {}); setInterval(drawSync, 30_000);
  const fresh = newCount(), updated = new Date(meta.updated);
  $("headline").textContent = visitSummary(); document.title = fresh ? `(${fresh}) Vethuku` : "Vethuku";
  drawChecked(); $("source-alert").hidden = meta.sources.every((s) => s.ok);
  if (Date.now() - updated > DAY) toast("Jobs haven’t been checked for over a day. Look at GitHub Actions.");
  if (/^[\w.-]+\/[\w.-]+$/.test(meta.repository || "")) { $("run").href = `https://github.com/${meta.repository}/actions/workflows/update.yml`; $("run").hidden = false; $("alerts-change").href = `https://github.com/${meta.repository}/actions/workflows/alerts.yml`; }
  settings.write("lastVisit", meta.updated);
  if (allItems().length) navigator.storage?.persist?.();
}
start();
