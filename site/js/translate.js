/* Part 6: translate adverts to English with the translator built into the browser.
   The text stays on this device. Browsers without one get a way to use Google Translate instead. */
import { button, copy, el, icon, plainText, toast } from "./core.js";

const NAMES = { de: "German", nl: "Dutch", ja: "Japanese", fr: "French", es: "Spanish", it: "Italian", pl: "Polish", pt: "Portuguese", sv: "Swedish", da: "Danish", no: "Norwegian", fi: "Finnish", cs: "Czech", hu: "Hungarian", ro: "Romanian", el: "Greek", bg: "Bulgarian" };
const WORDS = {
  en: "the and you your with for are our will have this that from work team", de: "und der die das wir mit für du sie ist ein eine bei auf deine zu",
  nl: "het een van en je wij jij met voor zijn op niet aan bij jouw ook", fr: "les des vous nous et pour une dans avec sur est votre notre du au",
  es: "los las para una con por que el del nuestro experiencia en tu sus", it: "il che per una con di sono della nostro nel gli sei dei alla", pl: "i w na z do oraz się jest dla praca od nasz twoje jako",
  pt: "para uma em você nossa nosso não dos são mais com que os da do", sv: "och att som är för av till på ett vi du med en i", da: "og af til er på det vi du med som et en i at", no: "og av til er på det vi du med som et en i å",
  fi: "ja ei että sekä tai ovat meillä sinulla kanssa olet myös on", cs: "se je že pro nebo jsme máme ve nás jako při na a v s", hu: "és az egy hogy nem vagy van ez meg amely a", ro: "și în pentru cu sunt este din sau echipa noastră de la",
};
const SETS = Object.entries(WORDS).map(([code, words]) => [code, new Set(words.split(" "))]);
const done = new Map(), showing = new Set(); // translations made during this visit, by original text

// ---- 6a. Which language is it written in? -----------------------------------
export function writtenIn(text) {
  const sample = text.slice(0, 6000);
  if ((sample.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) || []).length > sample.length * 0.15) return "ja";
  for (const [code, letters] of [["el", /[\u0370-\u03ff]/g], ["bg", /[\u0400-\u04ff]/g]]) if ((sample.match(letters) || []).length > sample.length * 0.2) return code;
  const words = sample.toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length < 25) return "en";
  const ranked = SETS.map(([code, set]) => [words.filter((word) => set.has(word)).length / words.length, code]).sort((a, b) => b[0] - a[0]);
  return ranked[0][0] > 0.06 ? ranked[0][1] : "en";
}

// ---- 6b. Translating block by block, so headings and lists stay in place -------
const BLOCK = "p, li, h4";
function pieces(box) {
  const found = [], walker = document.createTreeWalker(box, NodeFilter.SHOW_ELEMENT);
  const line = (node) => { for (const br of node.querySelectorAll("br")) br.replaceWith("\n"); return node.textContent; };
  for (let node = box; node; node = walker.nextNode()) {
    const inner = node.querySelector(`${BLOCK}, ul, ol`);
    if ((node === box || node.matches(BLOCK)) && !inner) found.push({ text: line(node.cloneNode(true)), put: (text) => { node.textContent = text; node.classList.add("lines"); } });
    else if (inner) for (const child of [...node.childNodes]) if ((child.nodeType === 3 || child.matches?.("strong, em")) && child.textContent.trim()) found.push({ text: child.textContent, put: (text) => { child.textContent = ` ${text} `; } });
  }
  return found.filter((piece) => piece.text.trim());
}
const parts = (text) => (text.length <= 1500 ? [text] : text.match(/[^.!?。]{1,1400}[.!?。]*\s*/g) || [text]);
async function translateText(translator, text) {
  const lines = [];
  for (const row of text.split("\n")) {
    let out = ""; for (const part of row.trim() ? parts(row) : []) out += (out && " ") + await translator.translate(part);
    lines.push(out);
  }
  return lines.join("\n");
}
async function run(language, original, title, box, progress) {
  const translator = await Translator.create({ sourceLanguage: language, targetLanguage: "en",
    monitor: (m) => m.addEventListener("downloadprogress", (event) => progress(`Getting ${NAMES[language]}, first time only: ${Math.round(event.loaded * 100)}%`)) });
  try {
    const copyOfBox = box.cloneNode(true), list = pieces(copyOfBox); // nothing on screen changes until all of it is ready
    for (const [n, piece] of list.entries()) { progress(`Translating: ${Math.round((n / list.length) * 100)}%`); piece.put(await translateText(translator, piece.text)); }
    done.set(original, { box: copyOfBox, title: await translateText(translator, title) });
  } finally { translator.destroy?.(); }
}

// ---- 6c. What the page shows ------------------------------------------------
/** The advert, with a translate bar above it when it isn't in English. `redraw` draws the page again. */
export function readable(box, title, redraw) {
  const original = plainText(box.innerHTML), language = writtenIn(original), name = NAMES[language];
  if (language === "en") return [box];
  const ready = showing.has(original) && done.get(original);
  if (ready) return [el("div", { class: "ask translate", role: "status" }, el("span", {}, el("strong", {}, ready.title), `Translated from ${name} by your browser. Check key details in the original.`),
    button("Show original", null, () => { showing.delete(original); redraw(); })), ready.box.cloneNode(true)];

  const note = el("span", { role: "status" }, el("strong", {}, `This advert is in ${name}`), `The job probably needs ${name} too, so check that before applying.`);
  const bar = el("div", { class: "ask translate" }, note);
  const start = button("Translate to English", "languages", async () => {
    if (done.has(original)) { showing.add(original); return redraw(); }
    start.disabled = true;
    try { await run(language, original, title, box, (text) => { start.replaceChildren(text); }); showing.add(original); if (bar.isConnected) redraw(); }
    catch { start.remove(); note.replaceChildren(el("strong", {}, "Your browser couldn’t translate this"), "Use Google Translate instead."); bar.append(google()); }
  }, { class: "btn primary" });
  const google = () => button("Copy and open Google Translate", "external-link", () => {
    open(`https://translate.google.com/?sl=${language}&tl=en&op=translate`, "_blank", "noopener"); copy(original); toast("Advert copied. Paste it into Google Translate.");
  });
  bar.append("Translator" in self ? start : google());
  return [bar, box];
}
/** Text for the Copy advert button: the translation when that is what's on screen. */
export function shownText(original) {
  const key = plainText(el("div", {}, original).innerHTML), found = [original, original.trim(), key].find((text) => showing.has(text) && done.has(text));
  return found ? `${done.get(found).title} (translated by the browser from ${NAMES[writtenIn(found)]})\n\n${plainText(done.get(found).box.innerHTML)}` : original;
}
