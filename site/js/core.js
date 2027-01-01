/* Part 1: shared helpers, storage and small interface pieces. */

export const DAY = 864e5;
export const $ = (id) => document.getElementById(id);
export const FIT = { strong: "Strong fit", good: "Good fit", stretch: "Stretch" };

// ---- 1.0 Where a job came from ---------------------------------------------
const HOSTED = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters", workable: "Workable" };
const BOARDS = { arbeitnow: "Arbeitnow", reed: "Reed", adzuna: "Adzuna" };
export const isBoard = (source) => source in BOARDS;
export const sourceName = (source) => BOARDS[source] || (HOSTED[source] ? `Company site (${HOSTED[source]})` : "Company site");
export const sourceShort = (source) => (isBoard(source) ? `Job board: ${BOARDS[source]}` : "Company site");

// ---- 1a. Building elements ------------------------------------------------
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else if (value !== false && value != null) node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat(2).filter((child) => child != null && child !== false));
  return node;
}
export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("class", "i"); svg.setAttribute("aria-hidden", "true"); use.setAttribute("href", "#i-" + name); svg.append(use);
  return svg;
}
export const button = (label, name, onclick, extra = {}) => el("button", { type: "button", class: "btn", onclick, ...extra }, name && icon(name), label);

// ---- 1b. Text and dates ---------------------------------------------------
export const plural = (n, word, many = word + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? word : many}`;
export const tidy = (text) => (text || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9+#]+/g, " ").trim();
export const companyKey = (text) => tidy(text).replace(/\b(ltd|limited|gmbh|plc|inc|se|ag|bv|group|company|co)\b/g, "").replace(/ /g, "").replace(/^jpmorgan(chase)?$/, "jpmorganchase");
export const isoDay = (date = new Date()) => new Date(date - date.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const fromDay = (text) => { const date = new Date(`${text}T00:00:00`); return text && !isNaN(date) ? date : null; };
export const startOfToday = () => new Date().setHours(0, 0, 0, 0);
export const shortDate = (date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
export function ago(date) {
  const minutes = Math.max(0, (Date.now() - date) / 6e4);
  if (minutes < 60) return minutes < 2 ? "just now" : `${Math.round(minutes)} minutes ago`;
  if (minutes < 1440) return plural(Math.round(minutes / 60), "hour") + " ago";
  return minutes < 86400 ? plural(Math.round(minutes / 1440), "day") + " ago" : plural(Math.round(minutes / 43800), "month") + " ago";
}
export function daysAgo(date) {
  const days = Math.round((startOfToday() - new Date(date).setHours(0, 0, 0, 0)) / DAY);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
export function plainText(html) {
  const doc = new DOMParser().parseFromString((html || "").replace(/<(ul|ol)\b[^>]*>/g, "\n$&").replace(/<li\b[^>]*>\s*/g, "$&- ").replace(/<br>|<\/(p|li|h4|ul|ol)>/g, "$&\n"), "text/html");
  return doc.body.textContent.replace(/[ \t]+\n/g, "\n").replace(/^- {2,}/gm, "- ").replace(/\n{3,}/g, "\n\n").trim();
}
export const webLink = (value) => { try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; } catch { return ""; } };

// ---- 1c. Storage: small settings in localStorage, the tracker in IndexedDB ------
export const settings = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem("jobfinder." + key)) ?? fallback; } catch { return fallback; } },
  write(key, value) { try { localStorage.setItem("jobfinder." + key, JSON.stringify(value)); } catch { /* private window: settings last for this visit */ } },
};
const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
async function shelf(mode, name = "items") {
  shelf.db ??= (() => {
    const open = indexedDB.open("jobfinder", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore("items", { keyPath: "id" }); open.result.createObjectStore("keys"); };
    return request(open);
  })();
  return (await shelf.db).transaction(name, mode).objectStore(name);
}
export const database = {
  async all() { return request((await shelf("readonly")).getAll()); },
  async put(items) { const store = await shelf("readwrite"); await Promise.all(items.map((item) => request(store.put(item)))); },
  async readKey() { return request((await shelf("readonly", "keys")).get("signin")); },
  async keepKey(value) { return request((await shelf("readwrite", "keys")).put(value, "signin")); },
  async forgetKey() { return request((await shelf("readwrite", "keys")).delete("signin")); },
  async remove(id) { return request((await shelf("readwrite")).delete(id)); },
};

// ---- 1d. Logos, with initials when there is none ---------------------------
let logos = new Map();
export function setLogos(map = {}) { logos = new Map(Object.entries(map).map(([name, file]) => [companyKey(name), file])); }
export function logo(company, size = "") {
  const key = companyKey(company), words = company.replace(/\([^)]*\)/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const file = logos.get(key) || [...logos].filter(([name]) => name.length >= 4 && key.startsWith(name)).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
  const box = el("span", { class: `logo ${size}`, "aria-hidden": "true" });
  const initials = () => { box.classList.add("text", "tone" + ([...key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5)); box.replaceChildren(((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase()); };
  if (file) box.append(el("img", { src: "logos/" + file, alt: "", loading: "lazy", onerror: initials })); else initials();
  return box;
}

/** The fit score as a small ring, used on cards and on the advert. */
export function scoreRing(score, fit, size = "") {
  const ring = el("span", { class: `score ${fit} ${size}`, role: "img", "aria-label": `${FIT[fit]}, ${score} out of 100`, title: `${FIT[fit]}, ${score} out of 100` }, el("b", {}, String(score)));
  ring.style.setProperty("--score", score);
  return ring;
}

// ---- 1e. Messages, copying, downloads ----------------------------------------
let timer;
export function toast(message, undo) {
  const box = $("toast"); clearTimeout(timer);
  box.replaceChildren(el("span", {}, message), ...(undo ? [el("button", { type: "button", onclick: () => { box.hidden = true; undo(); } }, "Undo")] : []));
  box.hidden = false; timer = setTimeout(() => { box.hidden = true; }, undo ? 6000 : 3500);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Advert copied"); } catch { toast("Copying is blocked in this browser. Select the text instead."); }
}
export function download(name, text, type = "application/json") {
  const link = el("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export const emptyBox = (title, text, ...rest) => el("div", { class: "empty" }, el("h2", {}, title), el("p", {}, text), rest);
