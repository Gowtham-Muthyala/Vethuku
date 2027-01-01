/* Part 4: start-up, page switching, dialogs. */
import { $, DAY, ago, el, icon, logo, plural, setLogos, settings, toast } from "./core.js";
import { appliedThisWeek, allItems, drawTracker, dueCount, exportBackup, exportCsv, exportHub, importData, loadTracker, startTracker } from "./tracker.js";
import { signIn, signOut } from "./lock.js";
import { closeJob, drawJobs, jobKeys, newCount, relink, showCompany, showJob, startJobs, visitSummary } from "./jobs.js";

let meta = { jobs: [], sources: [] };

function go(page) {
  document.body.dataset.page = page; closeJob();
  for (const name of ["jobs", "tracker"]) $("page-" + name).hidden = name !== page;
  for (const node of document.querySelectorAll("[data-go]")) node.toggleAttribute("aria-current", node.dataset.go === page);
  if (location.hash.slice(1) !== page) history.replaceState(null, "", "#" + page);
  if (page === "tracker") drawTracker(); else drawJobs();
}
function drawGoal() {
  const goal = settings.read("goal", 20), done = appliedThisWeek();
  $("goal-count").textContent = `${done} of ${goal}`; $("goal-text").textContent = done >= goal ? "applied this week. Goal met" : "applied this week";
  $("goal-blocks").replaceChildren(...Array.from({ length: goal }, (_, n) => el("i", { class: n < done ? "on" : "" })));
  $("nav-tracker").textContent = dueCount() || ""; $("nav-tracker").title = dueCount() ? `${plural(dueCount(), "job")} needing action` : "";
}
function drawSources() {
  const open = new Map(); for (const job of meta.jobs) open.set(job.sourceKey, (open.get(job.sourceKey) || 0) + 1);
  const name = (s) => el("span", { class: "with-logo" }, logo(s.name, "small"), el("span", {}, s.name, s.problem && el("small", {}, s.problem)));
  const group = (title, note, rows) => rows.length > 0 && el("section", {}, el("h3", {}, `${title} (${rows.length})`), el("p", { class: "soft" }, note), el("ul", { class: "sources" }, rows));
  const working = meta.sources.filter((s) => s.ok), failed = meta.sources.filter((s) => !s.ok), some = working.filter((s) => open.get(s.key)).sort((x, y) => open.get(y.key) - open.get(x.key));
  $("sources-note").textContent = !meta.sources.length ? "No check has finished yet." : `${working.length} of ${meta.sources.length} sources answered in the last check.`;
  $("sources-list").replaceChildren(...[
    group("Need attention", "These didn’t answer. Any jobs found earlier stay on the site.", failed.map((s) => el("li", {}, name(s), el("span", { class: "due" }, "No answer")))),
    group("With matching jobs", "Choose one to see all its open jobs.", some.map((s) => el("li", {}, el("button", { type: "button", onclick: () => { $("sources-dialog").close(); go("jobs"); showCompany(s.key); } }, name(s), el("b", {}, String(open.get(s.key))))))),
    group("Nothing suitable right now", "Checked and working, with no open Python job in your five countries that passes the title filter.", working.filter((s) => !open.get(s.key)).map((s) => el("li", {}, name(s)))),
    group("Check these yourself", "These career sites aren’t connected, so search them directly.", (meta.byHand || []).map((s) => el("li", {}, el("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, name(s), icon("external-link"))))),
  ].filter(Boolean));
}
function drawBackupNote() {
  const last = settings.read("backup", null);
  $("backup-note").textContent = last ? `Last backup: ${ago(last)}. Clearing your browser data would erase the tracker.` : "Clearing your browser data would erase the tracker, so download a backup now and then.";
}
function drawAlertsNote() {
  $("alerts-note").textContent = { on: "On. Each new strong match is emailed once to your sign-in email. To pause, choose the button, then Run workflow with off.",
    paused: "Paused. To start again, choose the button, then Run workflow with on." }[meta.alerts] || "Not started yet. Add the ALERT_APP_PASSWORD secret on GitHub, and alerts start by themselves at the next check.";
  $("alerts-change").hidden = !["on", "paused"].includes(meta.alerts) || !$("alerts-change").href;
}
function wire() {
  startTracker();
  for (const node of document.querySelectorAll("[data-go]")) node.addEventListener("click", () => go(node.dataset.go));
  for (const node of document.querySelectorAll("[data-open]")) node.addEventListener("click", () => {
    for (const open of document.querySelectorAll("dialog[open]")) open.close();
    if (node.dataset.open === "sources-dialog") drawSources(); else { drawBackupNote(); drawAlertsNote(); $("goal-input").value = settings.read("goal", 20); }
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
  $("export-backup").addEventListener("click", () => { exportBackup(); drawBackupNote(); }); $("export-csv").addEventListener("click", exportCsv); $("export-hub").addEventListener("click", exportHub);
  $("goal-input").addEventListener("change", (event) => { const goal = Math.min(60, Math.max(1, Math.round(event.target.valueAsNumber) || 20)); event.target.value = goal; settings.write("goal", goal); drawGoal(); });
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector("dialog[open]") || event.target.matches("input, select, textarea") || document.body.dataset.page !== "jobs") return;
    jobKeys(event);
  });
  addEventListener("hashchange", () => { if (["#jobs", "#tracker"].includes(location.hash)) go(location.hash.slice(1)); });
}
async function start() {
  const data = await signIn(); // nothing below runs, and no tracker data is read, until this succeeds
  const failed = !data, wanted = location.hash.match(/^#job-([0-9a-f]{12})$/)?.[1]; if (data) meta = data; // the link in an alert email
  for (const node of document.querySelectorAll("[data-private]")) node.hidden = false;
  wire(); await loadTracker(() => { relink(); drawGoal(); });
  setLogos(meta.logos); startJobs(meta.jobs); drawGoal(); go(location.hash === "#tracker" ? "tracker" : "jobs"); if (wanted && !showJob(wanted)) toast("That job is no longer in the list. It may be closed, or already in your tracker.");
  if (failed) { $("headline").textContent = "The job list didn’t load"; $("checked").textContent = "Refresh the page, or look at the latest run in GitHub Actions."; return; }
  const fresh = newCount(), updated = new Date(meta.updated);
  $("headline").textContent = visitSummary(); document.title = fresh ? `(${fresh}) Job finder` : "Job finder";
  $("checked").textContent = `Checked ${ago(updated)}`; $("source-alert").hidden = meta.sources.every((s) => s.ok);
  if (Date.now() - updated > DAY) toast("Jobs haven’t been checked for over a day. Look at GitHub Actions.");
  if (/^[\w.-]+\/[\w.-]+$/.test(meta.repository || "")) { $("run").href = `https://github.com/${meta.repository}/actions/workflows/update.yml`; $("run").hidden = false; $("alerts-change").href = `https://github.com/${meta.repository}/actions/workflows/alerts.yml`; }
  settings.write("lastVisit", meta.updated);
  if (allItems().length) navigator.storage?.persist?.();
}
start();
