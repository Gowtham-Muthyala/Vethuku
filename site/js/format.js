/* Part 7: give every advert the same layout.
   Employers mark up adverts in their own ways: bold text as titles, typed bullets, blank lines as spacing.
   This rebuilds each one as titles, paragraphs and lists. It never changes the words. */
import { el } from "./core.js";

const BULLET = /^[\s\u00a0]*(?:[•·●▪◦‣∙○■►➢✓✔]\s*|[-–—*]\s+)(?=\S)/;
const RULE = /^[\s\u00a0\-_=*~–—.]{4,}$/; // a row of dashes
const TAG = /^\s*\[?#LI-[\w-]+\]?\s*$/i; // LinkedIn tracking codes
const KNOWN = /^(about (us|you|the (role|team|job|company))|who (we are|you are)|what (you('|’)?ll (do|bring|need|get)|we offer|we('|’)?re looking for)|(key |job |your |main )?responsibilit(y|ies)|(required|preferred|basic|minimum|desired|key)? ?(qualifications|skills|requirements|experience)( and \w+)?|qualifications, capabilities,? and skills|(required|preferred) qualifications, capabilities,? and skills|(the )?role|overview|job (summary|description)|benefits|nice to have|location|education)$/i;
const LISTS = new Set(["UL", "OL"]);
const clean = (text) => text.replace(/[\s\u00a0]+/g, " ").trim();
const textOf = (nodes) => clean(nodes.map((node) => node.textContent).join(""));

/** True when everything readable in the line is bold. */
function allBold(nodes) {
  return nodes.every((node) => node.nodeName === "STRONG" || (node.nodeName === "EM" && node.querySelector("strong")) || !/[\p{L}\p{N}]/u.test(node.textContent));
}
function trimLine(nodes) {
  const line = el("span", {}, nodes); line.normalize();
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT), texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const node of texts) node.data = node.data.replace(/[\s\u00a0]+/g, " ");
  for (const node of texts) { node.data = node.data.replace(/^ +/, ""); if (node.data) break; }
  for (const node of texts.reverse()) { node.data = node.data.replace(/ +$/, ""); if (node.data) break; }
  return [...line.childNodes].filter((node) => node.textContent);
}
function dropBullet(nodes) {
  const walker = document.createTreeWalker(el("span", {}, nodes), NodeFilter.SHOW_TEXT), root = walker.root;
  while (walker.nextNode()) if (walker.currentNode.data.trim()) { walker.currentNode.data = walker.currentNode.data.replace(BULLET, ""); break; }
  return [...root.childNodes];
}

// ---- 7a. Read any markup as a flat run of lines and lists ------------------------
function read(container, out = [], title = false) {
  let run = [];
  const flush = (end) => { if (run.length && textOf(run)) out.push({ kind: "line", nodes: run, title }); run = []; if (end) out.push({ kind: end }); };
  for (const node of [...container.childNodes]) {
    const name = node.nodeName;
    if (name === "BR") flush("break");
    else if (name === "P" || name === "H4") { flush("gap"); read(node, out, name === "H4"); out.push({ kind: "gap" }); }
    else if (LISTS.has(name)) { flush("gap"); readList(node, out); out.push({ kind: "gap" }); }
    else if (name === "LI") { flush("gap"); out.push({ kind: "list", ordered: false, items: [readItem(node)].filter(Boolean) }); }
    else if (node.nodeType === 3 || name === "STRONG" || name === "EM") {
      if (node.querySelector?.("br")) for (const [n, part] of splitAtBreaks(node).entries()) { if (n) flush("break"); run.push(part); } else run.push(node);
    }
  }
  flush();
  return out;
}
function splitAtBreaks(node) {
  const parts = [node.cloneNode(false)];
  for (const child of [...node.childNodes]) if (child.nodeName === "BR") parts.push(node.cloneNode(false)); else parts.at(-1).append(child);
  return parts;
}
/** Some employers put a section title between the items of a list. It ends one list and starts the next. */
function readList(list, out) {
  const loose = [...list.childNodes].filter((node) => node.nodeName !== "LI" && !LISTS.has(node.nodeName) && clean(node.textContent));
  if (!loose.length) return out.push({ kind: "list", ordered: list.nodeName === "OL", items: readItems(list) });
  for (const node of [...list.childNodes]) {
    if (loose.includes(node)) out.push({ kind: "gap" }, { kind: "line", nodes: [node], title: /[:?]$/.test(clean(node.textContent)) }, { kind: "gap" });
    else if (node.nodeName === "LI") out.push({ kind: "list", ordered: list.nodeName === "OL", items: [readItem(node)].filter(Boolean) });
    else if (LISTS.has(node.nodeName)) readList(node, out);
  }
}
function readItems(list) {
  const items = [];
  for (const node of [...list.childNodes]) {
    if (node.nodeName === "LI") items.push(readItem(node));
    else if (LISTS.has(node.nodeName)) { const last = items.findLast(Boolean), inner = { kind: "list", ordered: node.nodeName === "OL", items: readItems(node) }; if (last) last.inner.push(inner); else items.push(...inner.items); }
    else if (clean(node.textContent)) items.push(readItem(el("li", {}, node)));
  }
  return items.filter(Boolean);
}
function readItem(node) {
  const lines = [], inner = [];
  for (const block of read(node)) if (block.kind === "line") lines.push(trimLine(lines.length ? block.nodes : dropBullet(block.nodes))); else if (block.kind === "list" && block.items.length) inner.push(block);
  return lines.length || inner.length ? { lines: lines.filter((line) => line.length), inner } : null;
}

// ---- 7b. Write it back as titles, paragraphs and lists ----------------------------
function drawList({ ordered, items }) {
  return el(ordered ? "ol" : "ul", {}, items.map(({ lines, inner }) => el("li", {}, lines.flatMap((line, n) => (n ? [el("br"), ...line] : line)), inner.map(drawList))));
}
export function tidyAdvert(box) {
  const blocks = [], last = () => blocks.at(-1);
  let paragraph = null, blank = 0;
  const addItem = (item, ordered = false) => { paragraph = null; if (last()?.kind === "list" && last().ordered === ordered) last().items.push(item); else blocks.push({ kind: "list", ordered, items: [item] }); };
  for (const block of read(box)) {
    if (block.kind === "gap") { paragraph = null; continue; }
    if (block.kind === "break") { if (++blank > 1) paragraph = null; continue; }
    blank = 0;
    if (block.kind === "list") { for (const item of block.items) addItem(item, block.ordered); continue; }
    const text = textOf(block.nodes);
    if (!text || RULE.test(text) || TAG.test(text)) { paragraph = null; continue; }
    if (BULLET.test(text)) { addItem({ lines: [trimLine(dropBullet(block.nodes))], inner: [] }); continue; }
    const short = text.length <= 90 && !/[.;,]$/.test(text);
    if (short && (block.title || allBold(block.nodes) || KNOWN.test(text.replace(/:$/, "")))) { paragraph = null; blocks.push({ kind: "title", text: text.replace(/\s*:$/, "") }); continue; }
    const nodes = trimLine(allBold(block.nodes) ? [document.createTextNode(text)] : block.nodes);
    if (paragraph) paragraph.lines.push(nodes); else blocks.push(paragraph = { kind: "text", lines: [nodes] });
  }
  box.replaceChildren(...blocks.map((block) => block.kind === "list" ? drawList(block) : block.kind === "title" ? el("h4", {}, block.text) : el("p", {}, block.lines.flatMap((line, n) => (n ? [el("br"), ...line] : line)))));
  return box;
}
/** Plain-text adverts, such as those from the Job Hunt Hub: each line becomes a paragraph, title or bullet. */
export function tidyText(text) {
  return tidyAdvert(el("div", { class: "jd" }, text.split(/\n/).map((line) => el("p", {}, line))));
}

// ---- 7c. An advert pasted from a web page ------------------------------------------
const TITLES = /^H[1-6]$/, SKIP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|SVG|BUTTON|IMG|META|LINK|HEAD|TITLE)$/i, BLOCKS = /^(P|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|TR|TABLE|TBODY|BLOCKQUOTE|PRE|DL|DT|DD)$/;
/** Keeps titles, bullets and bold from the copied page and drops everything else, as collector/clean.py does. */
export function fromPage(html) {
  const safe = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const walk = (node) => {
    if (node.nodeType === 3) return safe(node.data.replace(/\s+/g, " ")); if (node.nodeType !== 1 || SKIP.test(node.nodeName)) return "";
    const name = node.nodeName, inner = [...node.childNodes].map(walk).join(""), weight = node.style?.fontWeight || "", bold = /^(bold|[6-9]00)$/.test(weight) || (/^(B|STRONG)$/.test(name) && !/^(normal|[1-4]00)$/.test(weight));
    if (name === "BR") return "<br>"; if (!inner.trim()) return inner && " ";
    if (TITLES.test(name)) return `<h4>${inner.replace(/<[^>]+>/g, "")}</h4>`; if (/^(UL|OL|LI)$/.test(name)) return `<${name.toLowerCase()}>${inner}</${name.toLowerCase()}>`;
    if (/<(p|ul|ol|li|h4)>/.test(inner)) return inner; if (bold) return `<strong>${inner}</strong>`; if (/^(I|EM)$/.test(name)) return `<em>${inner}</em>`;
    return BLOCKS.test(name) ? `<p>${inner}</p>` : inner;
  };
  return walk(new DOMParser().parseFromString(html, "text/html").body);
}
/** An advert copied with Copy advert starts with the role, company, location and link. Returns those and the rest, or null. */
export function splitHeader(text) {
  const lines = text.trim().split("\n").map((line) => line.trim()), at = lines.slice(0, 8).findIndex((line) => /^https?:\/\/\S+$/.test(line)), top = lines.slice(0, Math.max(0, at)).filter(Boolean);
  if (top.length < 2 || top.length > 4 || top.some((line) => line.length > 140)) return null;
  return { role: top[0], company: top[1], location: top.slice(2).join(", "), url: lines[at], rest: lines.slice(at + 1).join("\n").trim() };
}
