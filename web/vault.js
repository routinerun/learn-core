/* The reader's own records of a section, such as the stories of their work: kept in this browser, and on the server only sealed.
   A record is { at, v }, see vaultRows in memory.js. The section reads and writes them here; keep.js carries them with the progress.
   Sealing: the key is made from the sync code in the browser (HKDF-SHA-256 → AES-GCM-256), so the server holds a blob it cannot open.
   The code has 60 bits, and the server keeps a SHA-256 fingerprint of it: whoever could try 2^60 codes against a stolen database
   could open the blob too. That is the honest strength of it. */
if (typeof vaultRows === "undefined" && typeof require !== "undefined") globalThis.vaultRows = require("./memory.js").vaultRows;      // in node, for the tests
const VAULT_SALT = "learn-sync:vault";
const vaultBytes = (s) => new TextEncoder().encode(s);
const vaultB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const vaultUnB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function vaultKey(code, section) {
  const raw = await crypto.subtle.importKey("raw", vaultBytes(code), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: vaultBytes(VAULT_SALT), info: vaultBytes(section) }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// { v: 1, iv, ct }: what the server keeps in place of the records.
async function seal(vault, code, section) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: vaultBytes(section) }, await vaultKey(code, section), vaultBytes(JSON.stringify(vault)));
  return { v: 1, iv: vaultB64(iv), ct: vaultB64(ct) };
}
// The records back, or null when the blob is not ours to open: another code, another section, or it was changed on the way.
async function unseal(box, code, section) {
  try {
    if (box?.v !== 1) return null;
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: vaultUnB64(box.iv), additionalData: vaultBytes(section) }, await vaultKey(code, section), vaultUnB64(box.ct));
    return vaultRows(JSON.parse(new TextDecoder().decode(plain)));
  } catch { return null; }
}

/* in the page: what the section calls */
const vaultNow = () => vaultRows(typeof store === "undefined" ? {} : store.get("vault", {}));
const vaultAll = () => Object.fromEntries(Object.entries(vaultNow()).filter(([, r]) => r.v !== null).map(([id, r]) => [id, r.v]));
const vaultGet = (id) => vaultNow()[id]?.v ?? null;
// at never goes back, even when the clock of this device is behind the one that wrote last.
function vaultPut(id, v) {
  const all = vaultNow();
  store.set("vault", { ...all, [id]: { at: Math.max(Date.now(), (all[id]?.at ?? 0) + 1), v } });
}
const vaultDrop = (id) => (vaultNow()[id] ? vaultPut(id, null) : undefined);
if (typeof module !== "undefined") module.exports = { seal, unseal };
