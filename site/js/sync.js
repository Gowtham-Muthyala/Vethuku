/* Part 12: the same tracker and resumes on every device. A locked copy lives in your own private GitHub repository.
   GitHub only ever sees encrypted text. Devices exchange records, and for each record the latest change wins. */
import { ago } from "./core.js";
import { announce, base64, lock, lockedCount, markSent, markWaiting, meta, readRecords, storeRecords, unbase64, unlock, whenWritten } from "./store.js";

const API = "https://api.github.com", SHARDS = 128, HEAD = "VK1\n", KEEP_GONE = 180 * 864e5, EVERY = 45_000;
let setup = null, status = { state: "off" }, timer = 0, busy = false, again = false, branch = "", onStatus = () => {};
const say = (state, text = "") => { status = { state, text, at: state === "done" ? Date.now() : status.at }; onStatus(); };

// ---- 12a. Talking to GitHub ---------------------------------------------------------------
class Stop extends Error { constructor(state, text) { super(text); this.state = state; } }
async function call(path, { method = "GET", body, allow = [] } = {}) {
  let reply;
  try { reply = await fetch(`${API}/repos/${setup.repo}${path}`, { method, cache: "no-store", headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${setup.token}`, "X-GitHub-Api-Version": "2022-11-28" }, body: body && JSON.stringify(body) }); }
  catch { throw new Stop("offline", "You’re offline. Changes are kept here and sent when you’re back."); }
  if (reply.ok || allow.includes(reply.status)) return { code: reply.status, data: await reply.json().catch(() => null) };
  if (reply.status === 401) throw new Stop("error", "GitHub didn’t accept the access key. It may have expired. Create a new one and replace the SYNC_TOKEN secret, then run the workflow.");
  if (reply.status === 404) throw new Stop("error", `GitHub can’t find ${setup.repo} with this access key. Check that the repository exists and the key was given access to it.`);
  if (reply.status === 429 || (reply.status === 403 && reply.headers.get("x-ratelimit-remaining") === "0")) throw new Stop("error", "GitHub asked for a pause. It will try again by itself.");
  if (reply.status === 403) throw new Stop("error", "The access key can’t save. Give it Contents: Read and write on this repository.");
  throw new Stop("error", `GitHub answered with an error (${reply.status}). It will try again by itself.`);
}
async function prepare() {
  if (branch) return;
  const { data } = await call("");
  if (data.private !== true) throw new Stop("error", `${setup.repo} is public. Make it private first. Nothing was sent.`);
  branch = data.default_branch || "main";
}
/** The newest commit, creating the first one in an empty repository. */
async function newest() {
  const find = () => call(`/git/ref/heads/${branch}`, { allow: [404, 409] }); let found = await find();
  if (found.code !== 200) { await call("/contents/README.md", { method: "PUT", allow: [409, 422], body: { message: "Start", branch, content: base64(new TextEncoder().encode("Encrypted data for Vethuku. Don’t edit these files by hand.\n")) } }); found = await find(); }
  if (found.code !== 200) throw new Stop("error", "The data repository could not be started. It will try again by itself.");
  return found.data.object.sha;
}

// ---- 12b. Sharing records out over files ------------------------------------------------------
function shardOf(key) { let hash = 2166136261; for (const byte of new TextEncoder().encode(key)) hash = Math.imul(hash ^ byte, 16777619) >>> 0; return `data/${(hash % SHARDS).toString(16).padStart(2, "0")}.txt`; }
async function readShard(path, sha) {
  const { data } = await call(`/git/blobs/${sha}`), text = new TextDecoder().decode(unbase64(data.content));
  const opened = text.startsWith(HEAD) ? await unlock(unbase64(text.slice(HEAD.length)), path) : null;
  if (!opened) throw new Stop("locked", "The saved copy was locked with an earlier code.");
  return opened;
}
async function eachOf(list, work, width = 8) { const queue = [...list]; await Promise.all(Array.from({ length: width }, async () => { while (queue.length) await work(queue.shift()); })); }
async function local() {
  const all = new Map(); for (const name of ["items", "files", "shared"]) for (const record of await readRecords(name)) all.set(`${name}/${record.id}`, record);
  for (const [key, stamp] of await meta.list("gone:")) if (!all.has(key)) { const cut = key.indexOf("/"); all.set(key, { name: key.slice(0, cut), id: key.slice(cut + 1), stamp, gone: true }); }
  return all;
}

// ---- 12c. One round: fetch what changed, merge, send what is waiting ------------------------------
async function round() {
  await prepare();
  const head = await newest(), known = (await meta.get("sync")) || {}, fresh = known.repo !== setup.repo, seen = fresh ? {} : known.files || {}; let changed = false;
  const commit = fresh || known.head !== head || (await meta.list("send:")).length ? (await call(`/git/commits/${head}`)).data : null;
  if (!commit) return false;
  let files = seen;
  if (fresh || known.head !== head) {
    const { data } = await call(`/git/trees/${commit.tree.sha}?recursive=1`); files = Object.fromEntries(data.tree.filter((one) => /^data\/[0-9a-f]{2}\.txt$/.test(one.path)).map((one) => [one.path, one.sha]));
    const mine = await local(), take = [], wait = new Map(), paths = Object.keys(files).filter((path) => files[path] !== seen[path]), lost = new Set(Object.keys(seen).filter((path) => !files[path])), theirs = new Map(), relock = new Set();
    await eachOf(paths, async (path) => { const { value, old } = await readShard(path, files[path]); if (old) relock.add(path); for (const record of value.records) theirs.set(`${record.name}/${record.id}`, record); });
    for (const [key, record] of theirs) {
      const own = mine.get(key);
      if (own && own.stamp >= record.stamp) { if (own.stamp > record.stamp) wait.set(key, own.stamp); continue; }
      if (key === "shared/settings" && own && fresh && !own.gone && !record.gone) { const both = { ...record, stamp: record.stamp + 1, value: { ...record.value, skipped: { ...own.value.skipped, ...record.value.skipped } } }; take.push(both); wait.set(key, both.stamp); continue; }
      take.push(record);
    }
    for (const [key, record] of mine) if (!theirs.has(key) && (fresh || lost.has(shardOf(key)) || paths.includes(shardOf(key)))) { if (!record.gone) wait.set(key, record.stamp); }
    if (take.length) { await storeRecords(take, false); changed = take.length > 0; }
    for (const path of relock) for (const key of theirs.keys()) if (shardOf(key) === path && !wait.has(key)) wait.set(key, Math.max(theirs.get(key).stamp, mine.get(key)?.stamp || 0));
    if (wait.size) await markWaiting(wait);
    await meta.set("sync", { repo: setup.repo, head, files });
    if (changed) announce();
  }
  const waiting = await meta.list("send:"); if (!waiting.length) return true;

  say("working", `Saving ${waiting.length === 1 ? "1 change" : `${waiting.length} changes`}`);
  const all = await local(), paths = new Set(waiting.map(([key]) => shardOf(key))), groups = new Map([...paths].map((path) => [path, []]));
  for (const [key, record] of all) if (groups.has(shardOf(key)) && !(record.gone && Date.now() - record.stamp > KEEP_GONE)) groups.get(shardOf(key)).push({ name: record.name, id: record.id, stamp: record.stamp, ...(record.gone ? { gone: true } : { value: record.value }) });
  const tree = []; for (const [path, records] of groups) tree.push({ path, mode: "100644", type: "blob", content: HEAD + base64(await lock({ records }, path)) });
  let base = commit.tree.sha; for (let n = 0; n < tree.length; n += 24) base = (await call("/git/trees", { method: "POST", body: { base_tree: base, tree: tree.slice(n, n + 24) } })).data.sha;
  const made = (await call("/git/commits", { method: "POST", body: { message: "Update", tree: base, parents: [head] } })).data.sha;
  const moved = await call(`/git/refs/heads/${branch}`, { method: "PATCH", allow: [409, 422], body: { sha: made, force: false } });
  if (moved.code !== 200) return null; // another device saved first: fetch its changes, then send again
  const after = (await call(`/git/trees/${base}?recursive=1`)).data.tree;
  await meta.set("sync", { repo: setup.repo, head: made, files: Object.fromEntries(after.filter((one) => /^data\/[0-9a-f]{2}\.txt$/.test(one.path)).map((one) => [one.path, one.sha])) });
  await markSent(waiting.filter(([key, stamp]) => all.get(key)?.stamp === stamp || !all.has(key)));
  return true;
}
/** Runs rounds until nothing is waiting. Only one tab works at a time. */
export async function syncNow() {
  clearTimeout(timer); if (!setup) return; if (busy) { again = true; return; }
  busy = true;
  try {
    await navigator.locks.request("vethuku-sync", async () => {
      if (status.state !== "done") say("working", "Checking for changes");
      for (let tries = 0; tries < 6; tries++) { again = false; const result = await round(); if (result === null) { await new Promise((next) => setTimeout(next, 300 + Math.random() * 700)); continue; } if (!again && !(await meta.list("send:")).length) break; }
    });
    const left = (await meta.list("send:")).length; say(left ? "working" : "done", left ? "Some changes are still waiting" : "");
  } catch (error) { if (!(error instanceof Stop)) console.error(error); say(error.state || "error", error instanceof Stop ? error.message : "Something went wrong while saving. It will try again by itself."); }
  busy = false; timer = setTimeout(() => { if (document.visibilityState === "visible") syncNow(); }, status.state === "error" ? EVERY * 2 : EVERY);
}

// ---- 12d. Start, and what to show -------------------------------------------------------------------
export function startSync(given, changed) {
  onStatus = changed;
  if (!given?.token || !/^[\w.-]+\/[\w.-]+$/.test(given.repo || "")) return say("off");
  setup = given; whenWritten(() => { if (status.state !== "locked") say("working", "Saving"); clearTimeout(timer); timer = setTimeout(syncNow, 1200); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncNow(); }); addEventListener("online", syncNow);
  return syncNow();
}
export const syncState = () => ({ ...status, repo: setup?.repo, locked: lockedCount() });
export const syncLine = () => ({ off: "Only on this device", working: "Saving…", done: `Synced ${status.at ? ago(status.at) : ""}`, offline: "Offline, will sync later", locked: "Needs your earlier code", error: "Sync needs attention" }[status.state]);
