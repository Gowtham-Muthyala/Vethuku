/* Part 9: resumes. Only the LaTeX is kept, compressed, in this browser. Pages are drawn when you open one.
   A file is stored under a fingerprint of its text, so the same resume sent to ten jobs is kept once. */
import { $, DAY, button, companyKey, copy, daysAgo, download, el, emptyBox, icon, logo, plural, toast } from "./core.js";
import { drawResume } from "./latex.js";
import { database } from "./store.js";
import { roundLine } from "./timeline.js";
import { allItems, advertOf, openItem, setResume } from "./tracker.js";

const files = new Map(), bases = new Map(); // fingerprint to file, id to base resume
const view = { open: null, version: null, style: null };
const LIMIT = 400_000;

// ---- 9a. Storing ------------------------------------------------------------------
const pack = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
const unpack = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
const tidyFile = (text) => text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trimEnd() + "\n"; // line endings don't make a new resume
const keep = (record) => database.putFile(record).catch(() => { toast("That resume could not be saved in this browser."); throw new Error("storage"); });
export const resumeText = async (id) => (files.has(id) ? unpack(files.get(id).data) : null);

/** Returns { id, same }. `same` means this exact resume was already stored. */
async function addText(text, name) {
  const clean = tidyFile(text);
  if (!/\\(documentclass|begin\{document\})/.test(clean)) throw new Error(`${name} isn’t a LaTeX resume. Choose the .tex file, not the PDF.`);
  if (clean.length > LIMIT) throw new Error(`${name} is too large for a resume.`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean))), id = [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (files.has(id)) { await keep(files.get(id)); return { id, same: true }; } // saved again, so it counts as in use on every device
  const record = { id, kind: "tex", name, data: await pack(clean), size: clean.length, addedAt: Date.now() };
  await keep(record); files.set(id, record);
  return { id, same: false };
}
const addFile = async (file) => addText(file.size > LIMIT ? "" : await file.text(), file.name);
const usedBy = (id) => allItems().filter((item) => item.resume?.file === id);
const baseOf = (id) => [...bases.values()].find((base) => base.versions.some((version) => version.file === id));

async function refill() {
  const all = await database.allFiles(); files.clear(); bases.clear(); for (const record of all) (record.kind === "base" ? bases : files).set(record.id, record);
}
/** After another tab or device changed something. */
export async function reloadResumes() { await refill(); drawResumes(); }
export async function loadResumes() {
  await refill().catch(() => {});
  for (const [id, file] of files) if (!baseOf(id) && !usedBy(id).length && Date.now() - file.addedAt > 30 * DAY) { files.delete(id); database.removeFile(id).catch(() => {}); } // nothing points to it any more
}
/** "Jo_Bloggs_Lead_Engineer_2page.tex" becomes "Lead Engineer": the name at the top of the resume is left out. */
async function titleFor(name, text) {
  const owner = new Set(((await drawResume(text).catch(() => null))?.text.split("\n")[0] || "").toLowerCase().split(/\s+/)), full = readableName(name);
  return full.split(" ").filter((word) => !owner.has(word.toLowerCase())).join(" ") || full;
}
const readableName = (name) => name.replace(/\.tex$/i, "").replace(/[_-]+/g, " ").replace(/\b(\d ?page|base|resume|cv|final|v\d+)\b/gi, " ").replace(/\s+/g, " ").trim() || "Resume";
async function saveBase(base) { await keep(base); bases.set(base.id, base); }

// ---- 9b. Attaching to a job -----------------------------------------------------------
const picker = (label, name, onfiles, { many = false, primary = false } = {}) => el("label", { class: "btn" + (primary ? " primary" : "") }, icon(name), label,
  el("input", { type: "file", accept: ".tex,text/x-tex,application/x-tex", multiple: many, onchange: async (event) => { const chosen = [...event.target.files]; event.target.value = ""; if (chosen.length) await onfiles(chosen); } }));
const problem = (error) => { if (error.message !== "storage") toast(error.message); };
export async function attachFile(item, file) {
  const { id, same } = await addFile(file);
  setResume(item, { file: id, name: file.name, at: Date.now() });
  toast(same ? "Attached. You already had this exact resume, so it’s stored once." : "Resume attached");
}
/** The resume part of one application. `redraw` draws the panel again. */
export function resumeSection(item, redraw) {
  const change = async (work) => { try { await work(); redraw(); } catch (error) { problem(error); } };
  const attach = (label, primary) => picker(label, "paperclip", ([file]) => change(() => attachFile(item, file)), { primary });
  const choices = [...bases.values()].sort((a, b) => a.title.localeCompare(b.title));
  const choose = choices.length > 0 && el("select", { "aria-label": "Use a base resume", onchange: (event) => { const base = bases.get(event.target.value); if (base) change(async () => { setResume(item, { file: base.versions.at(-1).file, name: base.versions.at(-1).name, at: Date.now() }); toast(`${base.title} attached`); }); } },
    el("option", { value: "" }, "Use a base resume"), choices.map((base) => el("option", { value: base.id }, base.title)));
  const has = item.resume && files.has(item.resume.file), base = has && baseOf(item.resume.file);
  return el("section", { class: "attach", id: "resume-part" }, el("h3", {}, "Resume"),
    has ? el("p", { class: "attached" }, icon("file-text"), el("span", {}, el("strong", {}, item.resume.name), el("small", {}, base ? `${base.title}, sent as it is` : `Attached ${daysAgo(item.resume.at)}`)))
      : el("p", { class: "soft" }, item.resume ? "This resume isn’t stored in this browser. Attach it again, or restore a backup." : "Attach the .tex file you sent, so it’s here when they call."),
    el("div", { class: "row-btns" }, has && button("View", "file-text", () => openBrief(item, "resume"), { class: "btn primary" }), attach(has ? "Replace" : "Attach .tex file", !has), choose,
      item.resume && button("Remove", "x", () => { const before = item.resume; setResume(item, null); redraw(); toast("Resume removed from this job", () => { setResume(item, before); redraw(); }); })));
}
/** Files named after a job reference, or the only job tracked at a company, find their own way. */
function jobFor(name, list) {
  const numbers = name.match(/\d{6,}/g) || [];
  for (const number of numbers) { const found = list.filter((item) => new RegExp(`(^|\\D)${number}(\\D|$)`).test(`${item.ref || ""} ${item.role} ${item.url}`)); if (found.length === 1) return found[0]; }
  if (numbers.length) return null; // it names one exact job, and that job isn't tracked
  const plain = companyKey(name.replace(/\.tex$/i, "").replace(/([a-z])([A-Z])/g, "$1$2")), found = list.filter((item) => companyKey(item.company).length >= 4 && plain.includes(companyKey(item.company)));
  return found.length === 1 ? found[0] : null;
}
async function matchFiles(chosen) {
  const list = allItems(), result = { done: 0, had: 0, lost: [], bad: [] };
  for (const file of chosen) {
    const item = jobFor(file.name, list);
    if (!item) { result.lost.push(file.name); continue; }
    try { const { id } = await addFile(file), now = allItems().find((one) => one.id === item.id); if (now.resume) { result.had++; continue; } setResume(now, { file: id, name: file.name, at: Date.now() }, true); result.done++; } catch (error) { if (error.message === "storage") break; result.bad.push(file.name); }
  }
  const note = $("resume-note"), list_ = (names) => el("ul", {}, names.map((name) => el("li", {}, name)));
  note.replaceChildren(el("strong", {}, `${plural(result.done, "resume")} attached`), ...[result.had && ` ${plural(result.had, "job")} already had one and ${result.had === 1 ? "was" : "were"} left alone.`,
    result.lost.length > 0 && el("details", {}, el("summary", {}, `${plural(result.lost.length, "file")} didn’t match one tracked job. Open the job in your tracker and attach it there.`), list_(result.lost)), result.bad.length > 0 && el("details", {}, el("summary", {}, `${plural(result.bad.length, "file")} couldn’t be read as LaTeX`), list_(result.bad))].filter(Boolean),
    button("Close", "x", () => { note.hidden = true; }));
  note.hidden = false; drawResumes();
}

// ---- 9c. Showing one resume --------------------------------------------------------------
const small = () => matchMedia("(max-width: 900px)").matches;
const fileName = (name) => (name || "resume").replace(/\.tex$/i, "").replace(/[^\p{L}\p{N}._ -]+/gu, "-");
/** A toolbar and the drawn pages. Fills `box`. */
async function showResume(box, id, name) {
  const source = await resumeText(id).catch(() => null); box.replaceChildren();
  if (source == null) return box.append(emptyBox("This resume isn’t here", "It isn’t stored in this browser. Attach it again, or restore a backup."));
  const paper = el("div", { class: "paper" }), bar = el("div", { class: "resume-bar" });
  box.append(bar, paper);
  let drawn; try { drawn = await drawResume(source); } catch (error) { drawn = null; paper.append(el("p", { class: "ask" }, `The preview couldn’t be drawn: ${error.message}. The LaTeX itself is safe.`), el("pre", {}, source)); }
  const draw = () => {
    const style = view.style || (small() ? "read" : "page");
    bar.replaceChildren(...[drawn && el("div", { class: "segment", role: "group", "aria-label": "Layout" }, [["page", "Pages"], ["read", "Easy read"]].map(([key, label]) => el("button", { type: "button", "aria-pressed": String(style === key), onclick: () => { view.style = key; draw(); } }, label))),
      button("Download .tex", "download", () => download(`${fileName(name)}.tex`, source, "text/x-tex")), button("Copy LaTeX", "copy", () => copy(source, "LaTeX copied")),
      drawn && button("Copy text", "copy", () => copy(drawn.text, "Resume text copied")), drawn && button("Print or save PDF", "printer", () => print(drawn.pages, name))].filter(Boolean));
    if (!drawn) return;
    paper.className = "paper " + style; paper.replaceChildren(...(style === "read" ? [drawn.flow] : drawn.pages));
    if (drawn.unknown.length) paper.append(el("p", { class: "soft foot" }, `The preview skips some formatting it doesn’t know: ${drawn.unknown.slice(0, 6).join(", ")}. All text is shown.`));
    fit();
  };
  const fit = () => { const page = paper.querySelector(".tex-page"); if (!page || !paper.clientWidth) return; paper.style.setProperty("--zoom", 1); const scale = Math.min(1.25, paper.clientWidth / page.offsetWidth); paper.style.setProperty("--zoom", scale.toFixed(4)); };
  draw(); new ResizeObserver(fit).observe(box);
}
/** Prints at true size, so "Save as PDF" in the print window gives A4 pages. */
function print(pages, name) {
  const root = el("div", { id: "print-root" }, pages.map((page) => page.cloneNode(true))), title = document.title;
  document.body.append(root); document.title = fileName(name);
  addEventListener("afterprint", () => { root.remove(); document.title = title; }, { once: true });
  window.print();
}

// ---- 9d. Ready for a call: the advert and the resume side by side ------------------------------
export function openBrief(item, first = "advert") {
  const dialog = $("brief-dialog"), tabs = [["advert", "Advert"], ["resume", "Resume"]], resume = el("section", { class: "pane", "data-pane": "resume", "aria-label": "Resume" });
  const show = (tab) => { dialog.dataset.tab = tab; for (const node of dialog.querySelectorAll("[data-tab-button]")) node.setAttribute("aria-pressed", String(node.dataset.tabButton === tab)); };
  const facts = [item.status, roundLine(item), item.applied && `applied ${daysAgo(new Date(item.applied + "T00:00:00"))}`, item.location, item.salary, item.recruiter && `contact: ${item.recruiter}`].filter(Boolean).join(". ");
  const fill = () => {
    if (item.resume && files.has(item.resume.file)) return showResume(resume, item.resume.file, item.resume.name);
    resume.replaceChildren(resumeSection(item, () => { item = allItems().find((one) => one.id === item.id); fill(); }));
  };
  dialog.tabIndex = -1; dialog.replaceChildren(
    el("header", {}, logo(item.company, "large"), el("div", {}, el("h2", {}, item.role || "No title"), el("p", { class: "soft" }, item.company), el("p", { class: "soft" }, facts)),
      el("div", { class: "segment phone-only", role: "group", "aria-label": "Show" }, tabs.map(([key, label]) => el("button", { type: "button", "data-tab-button": key, onclick: () => show(key) }, label))),
      button("Edit", "settings", () => { dialog.close(); openItem(item.id); }), el("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: () => dialog.close() }, icon("x"))),
    el("div", { class: "panes" }, el("section", { class: "pane", "data-pane": "advert", "aria-label": "Advert" }, item.notes && el("div", { class: "why notes" }, el("h3", {}, "Your notes"), el("p", {}, item.notes)), advertOf(item, () => openBrief(item, dialog.dataset.tab)) || emptyBox("No advert saved", "Jobs you added by hand don’t have one. Paste the main points into the notes.")), resume));
  show(first); for (const open of document.querySelectorAll("dialog[open]")) if (open !== dialog) open.close();
  if (!dialog.open) dialog.showModal();
  dialog.focus(); fill();
  // Adverts pasted from a career site start with a run of short labels. Begin at the real text, which is one scroll below them.
  const pane = dialog.querySelector("[data-pane=advert]"), blocks = [...pane.querySelectorAll(".jd > *")], start = blocks.findIndex((block) => block.tagName === "UL" || block.textContent.length > 140);
  if (!item.notes && start > 6) { const from = blocks[start - 1].tagName === "H4" ? blocks[start - 1] : blocks[start], scroller = small() ? dialog.querySelector(".panes") : pane; scroller.scrollTop = from.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 20; }
}

// ---- 9e. The Resumes page -----------------------------------------------------------------
const space = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const jobNames = (list) => (list.length === 1 ? `${list[0].company}, ${list[0].role}` : `Sent to ${plural(list.length, "job")}`);
const byBase = (base) => allItems().filter((item) => base.versions.some((version) => version.file === item.resume?.file));
export function drawResumes() {
  const attached = allItems().filter((item) => item.resume && files.has(item.resume.file)).length;
  $("resume-summary").textContent = files.size ? `${plural(files.size, "different resume")} on ${plural(attached, "job")}, using ${space([...files.values()].reduce((sum, file) => sum + file.data.length, 0))}` : "Your base resumes, and the ones you sent";
  if ($("page-resumes").hidden) return;
  const words = $("resume-search").value.toLowerCase().split(/\s+/).filter(Boolean), fits = (text) => words.every((word) => text.toLowerCase().includes(word));
  const baseRows = [...bases.values()].filter((base) => fits(`${base.title} ${base.versions.map((v) => v.name).join(" ")}`)).sort((a, b) => a.title.localeCompare(b.title));
  const sent = [...files.values()].map((file) => ({ file, jobs: usedBy(file.id) })).filter(({ file, jobs }) => jobs.length && !baseOf(file.id) && fits(`${file.name} ${jobs.map((job) => `${job.company} ${job.role} ${job.ref || ""}`).join(" ")}`)).sort((a, b) => b.file.addedAt - a.file.addedAt);
  const all = [...baseRows.map((base) => base.id), ...sent.map(({ file }) => file.id)];
  const before = view.open; if (!all.includes(view.open)) { view.open = small() ? null : all[0] ?? null; view.version = null; }
  const row = (id, lead, title, note) => el("button", { type: "button", class: "row", "aria-current": String(view.open === id), onclick: () => { view.open = id; view.version = null; document.body.classList.add("reading"); drawResumes(); drawOne(); } }, lead, el("span", { class: "row-text" }, el("strong", {}, title), el("span", { class: "soft" }, note)));
  const paper = () => el("span", { class: "logo tone0" }, icon("file-text"));
  $("resume-list").replaceChildren(...[
    el("h2", {}, "Base resumes"), ...baseRows.map((base) => { const used = byBase(base).length; return row(base.id, paper(), base.title, [used ? `Sent to ${plural(used, "job")}` : "Not sent yet", base.versions.length > 1 && plural(base.versions.length, "version")].filter(Boolean).join(", ")); }),
    !bases.size && el("p", { class: "soft none" }, "Add the resumes you start from, such as Lead, Python and Data."),
    el("h2", {}, "Tailored resumes"), ...sent.map(({ file, jobs }) => row(file.id, logo(jobs[0].company), jobs.length === 1 ? jobs[0].company : file.name, jobs.length === 1 ? jobs[0].role : jobNames(jobs))),
    !sent.length && el("p", { class: "soft none" }, words.length ? "Nothing matches." : "Attach a .tex file to a job in your tracker, or bring in many at once with Match files to jobs."),
  ].filter(Boolean));
  if (before !== view.open || !$("resume-detail").childElementCount) drawOne();
}
function drawOne() {
  const box = $("resume-detail"), base = bases.get(view.open), file = files.get(view.open); box.scrollTop = 0;
  if (!base && !file) return box.replaceChildren(emptyBox("No resumes yet", "Add a base resume to begin. Only the LaTeX is stored, and the pages are drawn here when you open one.", el("p", { class: "row-btns" }, picker("Add base resume", "plus", addBases, { many: true, primary: true }))));
  const version = base && (base.versions.find((one) => one.file === view.version) || base.versions.at(-1)), id = base ? version.file : file.id, name = base ? version.name : usedBy(id)[0]?.resume.name || file.name, jobs = base ? byBase(base) : usedBy(id);
  const title = base && el("input", { class: "title-input", "aria-label": "Name of this base resume", maxlength: 80, onchange: async () => { const text = title.value.trim(); if (!text) { title.value = base.title; return; } await saveBase({ ...bases.get(base.id), title: text }); drawResumes(); } }); if (title) title.value = base.title;
  const shown = el("div", {});
  box.replaceChildren(...[button("All resumes", "chevron-left", () => document.body.classList.remove("reading"), { class: "btn back" }),
    el("header", { class: "resume-head" }, base ? title : el("h2", {}, jobNames(jobs)), el("p", { class: "soft" }, name)),
    jobs.length > 0 && el("details", { class: "used", open: !base && jobs.length < 4 }, el("summary", {}, base ? `Sent to ${plural(jobs.length, "job")}` : plural(jobs.length, "job")), el("div", { class: "row-btns" }, jobs.map((job) => button(`${job.company}, ${job.role}`, null, () => openBrief(job), { class: "btn job-link" })))),
    base && el("div", { class: "row-btns" }, picker("Add new version", "plus", async ([chosen]) => { try { const { id: added } = await addFile(chosen), base = bases.get(view.open); const rest = base.versions.filter((one) => one.file !== added); view.version = null; await saveBase({ ...base, versions: [...rest, { file: added, name: chosen.name, at: Date.now() }] }); toast(rest.length < base.versions.length ? "You already had this version. It’s now the current one." : "New version added. The old one is kept."); drawResumes(); drawOne(); } catch (error) { problem(error); } }),
      base.versions.length > 1 && el("select", { "aria-label": "Version", onchange: (event) => { view.version = event.target.value; drawOne(); } }, [...base.versions].reverse().map((one, n) => el("option", { value: one.file, selected: one.file === id }, `${n ? "Version" : "Current version"} from ${new Date(one.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`))),
      button("Delete", "trash-2", () => { const gone = bases.get(base.id); bases.delete(base.id); database.removeFile(base.id).catch(() => {}); drawResumes(); drawOne(); toast(`${gone.title} deleted. Jobs you sent it to keep their copy.`, () => saveBase(gone).then(() => { view.open = base.id; drawResumes(); drawOne(); }).catch(() => {})); })),
    shown].filter(Boolean));
  showResume(shown, id, name);
}
async function addBases(chosen) {
  for (const file of chosen) {
    try { const { id } = await addFile(file), had = baseOf(id); if (had) { view.open = had.id; toast(`You already have this one, as ${had.title}`); continue; }
      const base = { id: "base-" + crypto.randomUUID(), kind: "base", title: await titleFor(file.name, await file.text()), versions: [{ file: id, name: file.name, at: Date.now() }] }; await saveBase(base); view.open = base.id; toast("Base resume added. Choose its name to change it."); } catch (error) { problem(error); }
  }
  drawResumes(); drawOne();
}

// ---- 9f. Backup, and start-up ----------------------------------------------------------------
export async function resumesForBackup() {
  const out = []; for (const file of files.values()) out.push({ name: file.name, addedAt: file.addedAt, id: file.id, text: await unpack(file.data) });
  return { files: out, bases: [...bases.values()] };
}
/** Fingerprints are worked out again, so a backup that was edited by hand can't mix files up. */
export async function resumesFromBackup(saved) {
  const ids = new Map();
  for (const file of saved?.files || []) { try { const { id } = await addText(String(file.text || ""), String(file.name || "resume.tex")); ids.set(file.id, id); } catch { /* not a resume, or storage is full: the rest still comes back */ } }
  for (const base of saved?.bases || []) {
    const versions = (base.versions || []).filter((one) => ids.has(one.file)).map((one) => ({ file: ids.get(one.file), name: String(one.name), at: Number(one.at) || Date.now() }));
    if (versions.length && /^base-[\w-]+$/.test(base.id) && !bases.has(base.id)) await saveBase({ id: base.id, kind: "base", title: String(base.title || "Resume").slice(0, 80), versions }).catch(() => {});
  }
  return ids;
}
export function startResumes() {
  $("resume-search").addEventListener("input", drawResumes);
  $("resume-tools").replaceChildren(picker("Match files to jobs", "paperclip", matchFiles, { many: true }), picker("Add base resume", "plus", addBases, { many: true, primary: true }));
  $("brief-dialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
}
