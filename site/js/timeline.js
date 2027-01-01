/* Part 10: how an application is moving. Days in each stage, and each interview round. */
import { DAY, button, el, fromDay, icon, isoDay, plural, shortDate, startOfToday } from "./core.js";

const OPEN = new Set(["To apply", "Applied", "Interviewing"]);
const RESULTS = [["booked", "Booked"], ["waiting", "Waiting for result"], ["passed", "Passed"], ["failed", "Not passed"]];
const KINDS = ["Recruiter call", "Online test", "Technical", "System design", "Hiring manager", "Panel", "Final"];
const between = (from, to) => Math.max(0, Math.round((to - from) / DAY));
const good = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(day || "") ? day : "");

// ---- 10a. Working it out --------------------------------------------------------------
/** Every stage so far, oldest first. Jobs tracked before this existed start from what is known. */
export function steps(item) {
  const known = Array.isArray(item.history) && item.history.length ? item.history.map((step) => ({ stage: step.stage, at: good(step.at) })) : [];
  if (!known.length) {
    if (!item.id.startsWith("hub-") || item.status === "To apply") known.push({ stage: "To apply", at: isoDay(new Date(item.createdAt)) });
    if (item.status !== "To apply") { known.push({ stage: "Applied", at: "" }); if (item.status !== "Applied") known.push({ stage: item.status, at: "" }); }
  }
  const applied = known.find((step) => step.stage === "Applied"); if (applied && good(item.applied)) applied.at = item.applied; // the "Applied on" field is the one you edit
  if (applied && known[0].stage === "To apply" && known[0].at > applied.at && applied.at) known.shift(); // added to the tracker after applying
  return known;
}
/** The history to store when a job moves. Moving back on the same day undoes the step. */
export function moved(item, stage) {
  const list = steps(item), today = isoDay(), last = list.at(-1);
  if (list.length > 1 && last.at === today && list.at(-2).stage === stage) return list.slice(0, -1);
  return [...list, { stage, at: today }];
}
const daysIn = (list, n) => { const from = fromDay(list[n].at), next = list[n + 1], to = next ? fromDay(next.at) : startOfToday(); return from && to ? between(from, to) : null; };
/** Days in the stage it is in now, or null when the date isn't known. */
export function daysInStage(item) { const list = steps(item); return OPEN.has(item.status) ? daysIn(list, list.length - 1) : null; }
const rounds = (item) => (Array.isArray(item.rounds) ? item.rounds : []);
const nameOf = (round, n) => round.name || `Round ${n + 1}`;
/** One line on where the interviews stand, such as "Round 2 of 4, Technical: waiting 3 days for the result". */
export function roundLine(item) {
  const list = rounds(item), at = list.findIndex((round) => !["passed", "failed"].includes(round.result)), total = Math.max(list.length, Number(item.roundsTotal) || 0);
  if (!list.length) return "";
  if (at < 0) return list.at(-1).result === "failed" ? `Stopped at round ${list.length}` : total > list.length ? `${plural(list.length, "round")} of ${total} passed, waiting for the next one` : `${plural(list.length, "round")} passed, waiting to hear`;
  const round = list[at], date = fromDay(round.date), place = `Round ${at + 1}${total > 1 ? ` of ${total}` : ""}${round.name ? `, ${round.name}` : ""}`;
  if (!date) return `${place}: ${round.result === "waiting" ? "waiting for the result" : "date not set"}`;
  const days = between(date, startOfToday());
  return date > startOfToday() ? `${place}: on ${shortDate(date)}` : days === 0 && round.result !== "waiting" ? `${place}: today` : `${place}: waiting ${days ? plural(days, "day") : "since today"} for the result`;
}

// ---- 10b. Showing it -------------------------------------------------------------------
/** `save(changes)` stores them and draws the panel again. */
export function timeline(item, save) {
  const list = steps(item), last = list.length - 1, applied = fromDay(list.find((step) => step.stage === "Applied")?.at), end = OPEN.has(item.status) ? startOfToday() : fromDay(list[last].at);
  const setDate = (n, at) => { const next = list.map((step, i) => (i === n ? { ...step, at } : step)); save({ history: next, ...(list[n].stage === "Applied" && { applied: at }) }); };
  const row = (step, n) => {
    const days = daysIn(list, n), open = n === last && OPEN.has(step.stage), stays = n !== last || open;
    return el("li", { class: "step" + (n === last ? " now" : "") }, el("div", { class: "step-top" }, el("strong", {}, step.stage === "To apply" ? "Saved" : step.stage),
      date(step.at, `Date moved to ${step.stage}`, (at) => setDate(n, at)), stays && el("span", { class: "soft" }, days === null ? "Add the dates to count days" : open ? `${plural(days, "day")} so far` : plural(days, "day"))),
    step.stage === "Interviewing" && n === list.findLastIndex((one) => one.stage === "Interviewing") && interview());
  };
  const date = (value, label, change) => { const input = el("input", { type: "date", "aria-label": label, onchange: () => change(good(input.value)) }); input.value = value || ""; return input; };
  function interview() {
    const all = rounds(item), edit = (n, changes) => save({ rounds: all.map((round, i) => (i === n ? { ...round, ...changes } : round)) }), line = roundLine(item);
    const total = el("input", { type: "number", min: 1, max: 15, inputmode: "numeric", "aria-label": "Rounds in total", onchange: () => save({ roundsTotal: Math.min(15, Math.max(0, Math.round(total.valueAsNumber) || 0)) || "" }) }); total.value = item.roundsTotal || "";
    return el("div", { class: "rounds" }, line && el("p", { class: "round-now" }, line),
      all.map((round, n) => {
        const name = el("input", { list: "round-kinds", placeholder: "What kind, for example Technical", maxlength: 60, "aria-label": `Round ${n + 1}, kind`, onchange: () => edit(n, { name: name.value.trim() }) }); name.value = round.name || "";
        const result = el("select", { "aria-label": `Round ${n + 1}, result`, onchange: () => edit(n, { result: result.value }) }, RESULTS.map(([key, label]) => el("option", { value: key }, label))); result.value = RESULTS.some(([key]) => key === round.result) ? round.result : "booked";
        return el("div", { class: "round " + result.value }, el("b", {}, String(n + 1)), name, date(round.date, `Round ${n + 1}, date`, (at) => edit(n, { date: at })), result,
          el("button", { type: "button", class: "icon-btn", "aria-label": `Delete ${nameOf(round, n)}`, onclick: () => save({ rounds: all.filter((_, i) => i !== n) }, `Round ${n + 1} deleted`) }, icon("x")));
      }),
      el("datalist", { id: "round-kinds" }, KINDS.map((kind) => el("option", { value: kind }))),
      el("div", { class: "row-btns" }, button(all.length ? "Add next round" : "Add first round", "plus", () => save({ rounds: [...all, { name: "", date: "", result: "booked" }] })), el("label", { class: "total" }, "Rounds in total, if you know", total)));
  }
  return el("section", { class: "attach trace" }, el("h3", {}, "Timeline"), applied && end && el("p", { class: "soft" }, OPEN.has(item.status) ? `${plural(between(applied, end), "day")} since you applied` : `${plural(between(applied, end), "day")} from applying to ${item.status === "Offer" ? "the offer" : "the rejection"}`),
    el("ol", {}, list.map(row)), item.status === "Applied" && el("p", { class: "soft" }, "Move it to Interviewing to record each round."));
}
