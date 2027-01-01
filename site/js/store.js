/* Part 11: locked storage. Every record is encrypted before the browser stores it, with a key made from your email and code.
   Signing out removes the key, so what stays on the device can't be read. */
import { settings, toast } from "./core.js";

const NAMES = ["items", "files", "shared"]; // tracked jobs, resumes, and small settings that follow you between devices
const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
let opening = null, vault = null, earlier = [], locked = 0;

// ---- 11a. The browser database --------------------------------------------------------
function open() {
  return opening ??= (() => {
    const req = indexedDB.open("jobfinder", 3);
    req.onupgradeneeded = () => {
      const db = req.result, has = (name) => db.objectStoreNames.contains(name);
      for (const name of NAMES) if (!has(name)) db.createObjectStore(name, { keyPath: "id" });
      for (const name of ["keys", "meta"]) if (!has(name)) db.createObjectStore(name); // meta: what still has to be sent, and what was deleted
    };
    req.onblocked = () => { toast("Close your other Vethuku tabs to finish an update."); };
    return request(req).then((db) => { db.onversionchange = () => { db.close(); toast("Vethuku was updated in another tab. Refresh this one."); }; return db; });
  })();
}
async function change(names, work) {
  const db = await open();
  return new Promise((resolve, reject) => { const tx = db.transaction(names, "readwrite"); tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); work((name) => tx.objectStore(name)); });
}
const readStore = async (name) => request((await open()).transaction(name).objectStore(name).getAll());
export const meta = {
  async get(key) { return request((await open()).transaction("meta").objectStore("meta").get(key)); },
  async set(key, value) { return change(["meta"], (at) => at("meta").put(value, key)); },
  /** Entries whose key starts with `start`, as [rest of key, value]. */
  async list(start) {
    const store = (await open()).transaction("meta").objectStore("meta"), range = IDBKeyRange.bound(start, start + "\uffff"), [keys, values] = await Promise.all([request(store.getAllKeys(range)), request(store.getAll(range))]);
    return keys.map((key, n) => [key.slice(start.length), values[n]]);
  },
};
export const signin = {
  async read() { return request((await open()).transaction("keys").objectStore("keys").get("signin")); },
  async keep(value) { return change(["keys"], (at) => at("keys").put(value, "signin")); },
  async forget() { return change(["keys"], (at) => { at("keys").delete("signin"); at("keys").delete("earlier"); }); },
  /** After the code changes, the old key is still needed once, to lock everything again with the new one. */
  async retire(key) { const list = (await request((await open()).transaction("keys").objectStore("keys").get("earlier"))) || []; return change(["keys"], (at) => { at("keys").delete("signin"); at("keys").put([...list, key].slice(-3), "earlier"); }); },
};

// ---- 11b. Locking and unlocking ---------------------------------------------------------
export async function makeVault(email, code) {
  const bytes = (text) => new TextEncoder().encode(text.normalize("NFKC")), who = email.trim().toLowerCase();
  const base = await crypto.subtle.importKey("raw", bytes(`${who}\n${code.trim()}`), "PBKDF2", false, ["deriveKey"]), salt = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(`vethuku-vault|${who}`))).slice(0, 16);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1_000_000 }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function useVault(key) { vault = key; earlier = (await request((await open()).transaction("keys").objectStore("keys").get("earlier")).catch(() => null)) || []; }
export function addEarlier(key) { earlier = [...earlier, key]; }
export const base64 = (bytes) => { let text = ""; for (let n = 0; n < bytes.length; n += 32768) text += String.fromCharCode(...bytes.subarray(n, n + 32768)); return btoa(text); };
export const unbase64 = (text) => Uint8Array.from(atob(text.replace(/\s/g, "")), (c) => c.charCodeAt(0));
const write = (value) => new TextEncoder().encode(JSON.stringify(value, (_, part) => (part instanceof Uint8Array ? { $bytes: base64(part) } : part)));
const parse = (bytes) => JSON.parse(new TextDecoder().decode(bytes), (_, part) => (part && typeof part.$bytes === "string" ? unbase64(part.$bytes) : part));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
/** `place` is mixed in, so a locked record can't be passed off as another one. */
export async function lock(value, place) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), plain = await through(write(value), new CompressionStream("gzip")), out = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(place) }, vault, plain));
  const all = new Uint8Array(12 + out.length); all.set(iv); all.set(out, 12); return all;
}
/** Returns { value, old }. `old` means an earlier code opened it, so it should be locked again. Null when no key fits. */
export async function unlock(bytes, place) {
  for (const [n, key] of [vault, ...earlier].entries()) {
    try { const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(place) }, key, bytes.slice(12)); return { value: parse(await through(new Uint8Array(plain), new DecompressionStream("gzip"))), old: n > 0 }; } catch { /* try the next key */ }
  }
  return null;
}

// ---- 11c. Records --------------------------------------------------------------------------
let clock = 0; const stampNow = () => (clock = Math.max(Date.now(), clock + 1));
const others = "BroadcastChannel" in self ? new BroadcastChannel("vethuku") : null, listeners = new Set();
/** Called with no arguments when records changed in another tab or came from another device. */
export const onOutsideChange = (work) => listeners.add(work);
export const announce = () => { for (const work of listeners) work(); others?.postMessage("changed"); };
if (others) others.onmessage = () => { for (const work of listeners) work(); };
let onWrite = () => {}; export const whenWritten = (work) => { onWrite = work; };
export const lockedCount = () => locked;

/** Every record as { name, id, stamp, value }. Ones stored before encryption existed are locked now. */
export async function readRecords(name) {
  const rows = await readStore(name), out = [], redo = []; if (name === "items") locked = 0;
  await Promise.all(rows.map(async (row) => {
    if (!row.box) { const stamp = row.updatedAt || row.addedAt || row.createdAt || 1; out.push({ name, id: row.id, stamp, value: row }); redo.push(out.at(-1)); return; }
    const opened = await unlock(row.box, `${name}/${row.id}`); if (!opened) { locked++; return; }
    out.push({ name, id: row.id, stamp: row.stamp, value: opened.value }); if (opened.old) redo.push({ name, id: row.id, stamp: row.stamp, value: opened.value });
  }));
  if (redo.length) await storeRecords(redo, true);
  return out;
}
/** `send` marks them for the other devices. Records arriving from another device are stored without it. */
export async function storeRecords(records, send) {
  const rows = await Promise.all(records.filter((one) => !one.gone).map(async (one) => ({ name: one.name, row: { id: one.id, stamp: one.stamp, box: await lock(one.value, `${one.name}/${one.id}`) } })));
  await change([...NAMES, "meta"], (at) => {
    for (const { name, row } of rows) { at(name).put(row); at("meta").delete(`gone:${name}/${row.id}`); }
    for (const one of records) { const key = `${one.name}/${one.id}`; if (one.gone) { at(one.name).delete(one.id); at("meta").put(one.stamp, `gone:${key}`); } if (send) at("meta").put(one.stamp, `send:${key}`); else at("meta").delete(`send:${key}`); }
  });
}
async function save(name, values) { await storeRecords(values.map((value) => ({ name, id: value.id, stamp: stampNow(), value })), true); others?.postMessage("changed"); onWrite(); }
async function erase(name, id) { await storeRecords([{ name, id, stamp: stampNow(), gone: true }], true); others?.postMessage("changed"); onWrite(); }
/** A sent record stops waiting, unless it changed again in the meantime. */
export async function markSent(sent) { const now = new Map(await meta.list("send:")); return change(["meta"], (at) => { for (const [key, stamp] of sent) if (now.get(key) === stamp) at("meta").delete(`send:${key}`); }); }
export const markWaiting = (list) => change(["meta"], (at) => { for (const [key, stamp] of list) at("meta").put(stamp, `send:${key}`); });

const values = async (name) => (await readRecords(name)).map((record) => record.value);
export const database = {
  all: () => values("items"), put: (items) => save("items", items), remove: (id) => erase("items", id),
  allFiles: () => values("files"), putFile: (record) => save("files", [record]), removeFile: (id) => erase("files", id),
};

// ---- 11d. Small settings that follow you -----------------------------------------------------
const SHARED = ["skipped", "goal"];
export async function loadShared() {
  const found = (await readRecords("shared")).find((record) => record.id === "settings");
  if (found) { for (const key of SHARED) if (key in found.value) settings.write(key, found.value[key]); }
  else if (SHARED.some((key) => settings.read(key, null) !== null)) await saveShared();
}
export const saveShared = () => save("shared", [{ id: "settings", ...Object.fromEntries(SHARED.map((key) => [key, settings.read(key, null)]).filter(([, value]) => value !== null)) }]).catch(() => {});
