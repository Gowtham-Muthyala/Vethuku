/* Part 5: sign-in. Opens the data that collector/lock.py encrypted.
   There is no password check to skip: without the right email and code the data stays unreadable. */
import { $ } from "./core.js";
import { makeVault, signin, useVault } from "./store.js";

const HEADER = 23, NONCE = 12, KEEP = 30 * 864e5, VISIT = 12 * 36e5;
const DATA = "data/jobs.bin";

async function makeKey(email, code, salt, iterations) {
  const secret = new TextEncoder().encode(`${email.trim().toLowerCase()}\n${code.trim()}`.normalize("NFKC"));
  const base = await crypto.subtle.importKey("raw", secret, "PBKDF2", false, ["deriveKey"]);
  // Not extractable: the browser can use this key but no page can read it out.
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
}
async function openData(bytes, key) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(HEADER, HEADER + NONCE), additionalData: bytes.slice(0, HEADER) }, key, bytes.slice(HEADER + NONCE));
  return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
async function download() {
  const reply = await fetch(`${DATA}?t=${Math.floor(Date.now() / 6e4)}`);
  if (!reply.ok) throw new Error(reply.status === 404 ? "none" : "offline");
  const bytes = new Uint8Array(await reply.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 3)) !== "JF1") throw new Error("offline");
  return bytes;
}
/** Without "Keep me signed in", a refresh stays signed in but a new tab asks again. The mark lives only as long as the tab. */
const tabMark = {
  read() { try { return sessionStorage.getItem("jobfinder.tab"); } catch { return null; } },
  write(mark) { try { sessionStorage.setItem("jobfinder.tab", mark); } catch { /* storage blocked: each refresh asks again */ } },
};
async function remember(key, vault, keep, earlier) {
  if (keep) return signin.keep({ key, vault, until: Date.now() + KEEP });
  const tab = earlier?.tab || crypto.randomUUID(); // another open tab may still use the earlier mark
  tabMark.write(tab);
  return signin.keep({ key, vault, until: Date.now() + VISIT, tab });
}
let account = ""; export const signedInAs = () => account;
export async function signOut() { await signin.forget().catch(() => {}); location.reload(); }

/** Resolves with the opened data once the right email and code are given (or remembered). */
export async function signIn() {
  const form = $("signin-form"), note = $("signin-note"), send = $("signin-send");
  let bytes = null, problem = "";
  try { bytes = await download(); } catch (error) {
    problem = error.message === "none" ? "No jobs have been published yet. Wait for the first check to finish, then refresh." : "The data didn’t load. Check your connection and refresh.";
  }
  const kept = await signin.read().catch(() => null);
  const otherTab = kept?.tab && kept.tab !== tabMark.read();
  if (kept && !kept.vault) problem ||= "Sign in once more. Your tracker and resumes are now encrypted with your code.";
  if (kept?.vault && kept.until > Date.now() && !otherTab) {
    await useVault(kept.vault);
    if (!bytes) return null; // signed in before, but the job list is unreachable: the tracker still opens
    try { return await openData(bytes, kept.key); } catch { problem = "Your email or code was changed. Sign in with the new one."; await signin.retire(kept.vault).catch(() => {}); }
  }
  else if (kept && (!otherTab || kept.until <= Date.now())) await signin.forget().catch(() => {});

  $("signin").hidden = false; note.textContent = problem; send.disabled = !bytes; if (bytes) $("signin-email").focus();
  $("signin-show").addEventListener("click", () => {
    const show = $("signin-code").type === "password"; $("signin-code").type = show ? "text" : "password";
    $("signin-show").textContent = show ? "Hide" : "Show"; $("signin-show").setAttribute("aria-pressed", String(show));
  });
  return new Promise((resolve) => form.addEventListener("submit", async (event) => {
    event.preventDefault(); if (send.disabled) return;
    send.disabled = true; send.textContent = "Checking"; note.textContent = "";
    try {
      const view = new DataView(bytes.buffer), key = await makeKey($("signin-email").value, $("signin-code").value, bytes.slice(3, 19), view.getUint32(19));
      const data = await openData(bytes, key);
      const vault = await makeVault($("signin-email").value, $("signin-code").value); await useVault(vault); account = $("signin-email").value;
      await remember(key, vault, $("signin-keep").checked, otherTab && kept).catch(() => {});
      form.reset(); $("signin").hidden = true; resolve(data);
    } catch (error) {
      const length = $("signin-code").value.trim().length;
      note.textContent = error.name === "OperationError"
        ? `That email and code don’t match the ones used in the last run. You entered ${length} characters for the code. If you changed a secret on GitHub, run the workflow again first.`
        : "Your browser couldn’t open the data. Update it, or try the latest Chrome, Edge, Firefox or Safari.";
      $("signin-code").focus();
    }
    send.disabled = false; send.textContent = "Sign in";
  }));
}
