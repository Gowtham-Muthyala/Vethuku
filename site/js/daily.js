/* Part 16: the Daily page. The calendar date picks each item, so every device shows the same thing without saving anything.
   Answers open at 6 pm on this device's clock. The three days before today can be opened at any time. */
import { $, el, icon, settings } from "./core.js";
import { BEHAVIOURAL, DESIGN, GAMES, QUOTES, TECHNICAL } from "./daily-bank.js";

const OPENS = 18, KEPT = 3;
const PROBLEMS = [["technical", "Technical problem", TECHNICAL], ["behavioural", "Behavioural question", BEHAVIOURAL], ["design", "Solution design", DESIGN]];
const number = (date) => Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
const FIRST = number(new Date(2027, 0, 1));
/** Goes through a list in order, one item a day, then starts again. */
export const pick = (list, day) => list[(((day - FIRST) % list.length) + list.length) % list.length];
const before = (now, days) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
let back = 0, drawn = "";

function wait(now) {
  const minutes = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate(), OPENS) - now) / 60_000), hours = Math.floor(minutes / 60);
  return [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");
}
/** Plain text with "- " bullets and ~~~ code to page elements. Nothing is read as HTML. */
function words(text) {
  return text.split(/^~~~\w*\n([\s\S]*?)\n~~~$/m).flatMap((part, n) => n % 2 ? [el("pre", { tabindex: "0", "aria-label": "Code" }, el("code", {}, part))]
    : part.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean).map((block) => block.startsWith("- ") ? el("ul", {}, block.split("\n").map((line) => el("li", {}, line.replace(/^- /, "")))) : el("p", {}, block)));
}
const revealed = () => settings.read("revealed", []);
function remember(key, open) {
  const oldest = number(new Date()) - KEPT, rest = revealed().filter((one) => one !== key && Number(one.split(" ")[0]) >= oldest);
  settings.write("revealed", open ? [...rest, key] : rest);
}
function problem([kind, label, list], day, now) {
  const item = pick(list, day), key = `${day} ${kind}`, locked = back === 0 && now.getHours() < OPENS, open = !locked && revealed().includes(key), id = `solution-${kind}`;
  const toggle = el("button", { type: "button", class: "btn" + (locked || open ? "" : " primary"), disabled: locked, "aria-expanded": String(open), "aria-controls": id, onclick: () => { remember(key, !open); drawDaily(); $(`reveal-${kind}`).focus({ preventScroll: true }); }, id: `reveal-${kind}` },
    icon(locked ? "clock" : open ? "eye-off" : "eye"), open ? "Hide solution" : "Reveal solution");
  return el("section", { class: "panel problem", "aria-labelledby": `title-${kind}` }, el("h2", {}, label), el("h3", { id: `title-${kind}` }, item.title), el("div", { class: "text" }, words(item.problem)),
    el("div", { class: "row-btns" }, toggle, locked && el("span", { class: "soft" }, `Opens at 6 pm, in ${wait(now)}`)), el("div", { id, class: "text solution", hidden: !open }, open && words(item.solution)));
}
export function drawDaily() {
  const now = new Date(), date = before(now, back), day = number(date), quote = pick(QUOTES, day), game = pick(GAMES, day);
  drawn = `${number(now)} ${now.getHours() < OPENS}`;
  const long = (one) => one.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  $("daily-date").textContent = long(date);
  $("daily-days").replaceChildren(...Array.from({ length: KEPT + 1 }, (_, n) => el("button", { type: "button", "aria-pressed": String(n === back), title: long(before(now, n)), onclick: () => { back = n; drawDaily(); $("daily-body").scrollTop = 0; } },
    n === 0 ? "Today" : n === 1 ? "Yesterday" : before(now, n).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }))));
  $("daily-body").replaceChildren(
    el("figure", { class: "quote" }, el("blockquote", {}, `“${quote.text}”`), el("figcaption", {}, quote.by)),
    el("section", { class: "panel theory", "aria-labelledby": "title-game" }, el("h2", {}, "Game theory"), el("h3", { id: "title-game" }, game.title), el("p", {}, game.idea), el("h4", {}, "In an interview"), el("p", {}, game.use), el("h4", {}, back ? "To try" : "Try today"), el("p", {}, game.today)),
    el("div", { class: "problems" }, PROBLEMS.map((one) => problem(one, day, now))));
}
/** Keeps an open page right: the countdown each minute, the button at 6 pm and the new items at midnight. */
export function tickDaily() {
  if (document.body.dataset.page !== "daily") return;
  const now = new Date();
  if (drawn !== `${number(now)} ${now.getHours() < OPENS}`) { if (drawn.split(" ")[0] !== String(number(now))) back = 0; const top = $("daily-body").scrollTop; drawDaily(); $("daily-body").scrollTop = top; return; }
  for (const note of document.querySelectorAll("#daily-body .row-btns .soft")) note.textContent = `Opens at 6 pm, in ${wait(now)}`;
}
