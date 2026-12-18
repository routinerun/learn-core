/* The progress outside this browser: a copy as text (save, copy, share, load), and sync between devices by a code.
   Sec.summary() gives the lines of the copy that a person reads: what is passed, what is open. */

/* ---------- a copy of the progress ---------- */
// The reader's own records (vault.js) travel with the progress, but only in a section that has them.
const progressNow = () => { const vault = vaultNow(); return { known: knownNow(), seen: store.get("seen", 0), ...(Object.keys(vault).length ? { vault } : {}) }; };
const emptyCopy = ({ known, vault }) => !Object.keys(known).length && !Object.keys(vault ?? {}).length;
// A copy is read by people and assistants: the reader's own records go into it only when they tick the box (#c-vault) for it.
const copyNow = () => { const { vault, ...now } = progressNow(); return $("c-vault")?.checked && vault ? { ...now, vault } : now; };
const dateOf = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
function copyText() {
  const now = progressNow(), { known } = now, lost = Object.keys(known).filter((id) => !knows(known[id]) && exists(id)), firm = oldest(known).filter((id) => known[id].box > 2 && exists(id)).length;
  return [`# ${txt("copy.head", { date: dateOf(today()) })}`, txt("copy.about"), txt("copy.ask"), ...Sec.summary(),
    txt("copy.known", { n: oldest(known).filter(exists).length, firm }), lost.length ? `## ${txt("copy.lost")}\n\n${lost.map((id) => `- ${Sec.face(id).name}: ${Sec.face(id).ask}`).join("\n")}` : "",
    txt("copy.keep"), JSON.stringify({ [SECTION]: 1, saved: dateOf(today()), ...copyNow() })].filter(Boolean).join("\n\n") + "\n";
}
function drawCopy() {
  if (!$("c-save")) return;
  const none = emptyCopy(progressNow()), last = store.get("copied", 0), ago = today() - last;
  for (const id of ["c-save", "c-copy", "c-share"]) $(id).disabled = none;
  $("c-share").hidden = !navigator.share;
  $("c-last").textContent = none ? txt("copy.none") : !last ? txt("copy.never") : txt("copy.last", { when: ago < 1 ? txt("learn.now") : txt("copy.ago", { n: ago }) });
}
const sayCopy = (text, undo) => { $("c-say").innerHTML = `<div class="note"><p>${esc(text)}</p>${undo ? `<p><button class="btn" data-undo>${esc(txt("copy.undo"))}</button></p>` : ""}</div>`; };
function copyMade(text) {
  store.set("copied", today());
  navigator.storage?.persist?.().catch(() => {});               // ask the browser not to clean the storage by itself
  drawCopy();
  sayCopy(text);
}
const copyName = () => `${SECTION}-${dateOf(today())}.txt`;
let beforeCopy = null;
function putProgress({ known, seen, vault }) {
  keepKnown(known, false);
  store.set("seen", seen);
  if (vault) store.set("vault", vault);
  Sec.redraw();
}
function loadCopy(text) {
  const theirs = readCopy(text, SECTION);
  if (!theirs) return sayCopy(txt("copy.bad"));
  const mine = structuredClone(progressNow()), all = joinCopy(mine, theirs);
  beforeCopy = all.took ? mine : null;
  if (all.took) putProgress(all);
  $("c-text").value = "";
  sayCopy(all.took ? txt("copy.loaded", { n: Sec.path.filter(passed).length, all: Sec.path.length }) : txt("copy.same"), !!all.took);
}
if ($("c-save")) {
  $("c-save").addEventListener("click", () => {
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([copyText()], { type: "text/plain" }));
    a.href = url; a.download = copyName(); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
    copyMade(txt("copy.saved", { name: a.download }));
  });
  $("c-copy").addEventListener("click", () => navigator.clipboard.writeText(copyText()).then(() => copyMade(txt("copy.copied")), () => sayCopy(txt("copy.nocopy"))));
  $("c-share").addEventListener("click", () => {
    const text = copyText(), files = [new File([text], copyName(), { type: "text/plain" })];
    navigator.share(navigator.canShare?.({ files }) ? { files } : { text }).then(() => copyMade(txt("copy.shared")), (e) => { if (e.name !== "AbortError") sayCopy(txt("copy.noshare")); });
  });
  $("c-go").addEventListener("click", () => loadCopy($("c-text").value));
  $("c-file").addEventListener("change", async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    const text = file.size < 2e7 ? await file.text().catch(() => "") : "";
    e.target.value = "";                                         // the same file can be chosen again
    loadCopy(text);
  });
  $("c-say").addEventListener("click", (e) => {
    if (!e.target.closest("[data-undo]") || !beforeCopy) return;
    putProgress(beforeCopy);
    beforeCopy = null;
    sayCopy(txt("copy.undone"));
  });
}

/* ---------- sync: the same progress on every device, by a code and without an account ----------
   One code serves every section of learn.routinerun.com: the code is kept under the portal's key, the progress under the section's. */
const CODEKEY = "learn.sync";
// Algorithms kept its code under its own key before: a code made there is taken here too.
const readSync = () => { try { return JSON.parse(localStorage.getItem(CODEKEY)) ?? JSON.parse(localStorage.getItem("algorhythm.sync")) ?? {}; } catch { return {}; } };
const S = { code: readSync().code || "", when: readSync().when || 0, busy: false, dirty: false, applying: false, timer: 0, error: "", say: null, sure: false, qr: false, offer: "", maybe: "" };
const syncable = () => !!D.section.sync && /^https?:$/.test(location.protocol);   // a page saved to disk has no address the server lets in
const linkOf = (code) => `${D.section.site}/#sync-${code}`;
// The reader's own records go to the server sealed and come back opened: the server never sees them. A blob this code cannot open
// stops the meeting (status 0) rather than being written over.
async function ask(code, method, data, version) {
  if (data?.vault) data = { ...data, vault: await seal(data.vault, code, SECTION) };
  const r = await fetch(`${D.section.sync}/v1/progress${method === "DELETE" ? "" : "/" + SECTION}`, { method, cache: "no-store", body: data && JSON.stringify(data),
    headers: { authorization: "Sync " + code, ...(data ? { "content-type": "application/json", "if-match": `"${version}"` } : {}) } });
  const body = await r.json().catch(() => ({}));
  if (body.data?.vault) {
    const vault = await unseal(body.data.vault, code, SECTION);
    if (!vault) return { status: 0 };
    body.data = { ...body.data, vault };
  }
  return { status: r.status, data: body.data, version: body.version };
}
async function syncNow(code = S.code, fresh = false) {
  if (!code || S.busy || !syncable()) return;
  clearTimeout(S.timer);
  Object.assign(S, { busy: true, dirty: false, say: null });
  drawSync();
  const got = await meet(structuredClone(progressNow()), (m, data, v) => ask(code, m, data, v), (data) => readCopy(JSON.stringify({ [SECTION]: 1, ...data }), SECTION), fresh).catch(() => ({ status: 0 }));
  S.busy = false;
  if (got.status === 200) {
    if (got.all.took) { S.applying = true; putProgress(got.all); S.applying = false; S.say = () => txt("sync.took"); }
    Object.assign(S, { code, when: Date.now(), error: "" });
    try { localStorage.setItem(CODEKEY, JSON.stringify({ code, when: S.when })); } catch {}
  } else Object.assign(S, { error: got.status === 404 ? "nocode" : got.status === 429 ? "often" : "offline", maybe: got.status === 404 ? code : "" });
  drawSync();
  drawCopy();
  if (S.dirty || (S.error && S.code && got.status !== 404)) later(S.error ? 6e4 : 3e3);
}
function later(wait = 3e3) { clearTimeout(S.timer); S.timer = setTimeout(syncNow, wait); }
saved = (key) => { if (S.code && !S.applying && /^(known|seen|vault)$/.test(key)) { S.dirty = true; later(); } };
function syncOff() {
  clearTimeout(S.timer);
  Object.assign(S, { code: "", when: 0, error: "", qr: false, sure: false });
  try { localStorage.removeItem(CODEKEY); } catch {}
  store.drop("sync");
}
function drawSync() {
  const box = $("sync");
  if (!box) return;
  if (!syncable()) return void (box.innerHTML = `<h3>${esc(txt("sync.title"))}</h3><p class="small soft">${esc(txt("sync.file"))} <a href="${D.section.site}/">${esc(D.section.site.replace(/^https?:\/\//, ""))}</a></p>`);
  const errors = { nocode: () => txt("sync.nocode"), badcode: () => txt("sync.badcode"), often: () => txt("sync.often"), offline: () => txt("sync.offline") };
  const say = S.error ? errors[S.error]() : S.say?.(), privacy = D.section.privacy ?? `${D.section.site}${U.lang === langs[0] ? "" : "/" + U.lang}/privacy/`;
  const when = S.when && (Date.now() - S.when < 6e4 ? txt("sync.just") : new Date(S.when).toLocaleString(U.lang, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }));
  const offer = S.offer && S.offer !== S.code ? `<div class="note"><p>${esc(txt("sync.switch", { code: showCode(S.offer) }))}</p><p><button class="btn main" data-s="take">${esc(txt("sync.go"))}</button></p></div>` : "";
  box.innerHTML = `<h3>${esc(txt("sync.title"))}</h3>` + (!S.code
    ? `<p>${esc(txt("sync.note"))}</p><p class="small soft">${esc(txt("sync.what"))}${D.section.vault ? " " + esc(txt("sync.sealed")) : ""} <a href="${privacy}">${esc(txt("sync.privacy"))}</a></p>
      <p class="tools"><button class="btn main" data-s="new"${S.busy ? " disabled" : ""}>${esc(txt("sync.on"))}</button></p>
      <details${S.error === "nocode" || S.error === "badcode" ? " open" : ""}><summary>${esc(txt("sync.have"))}</summary>
        <p class="tools"><input id="s-key" class="synccode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="XXXX-XXXX-XXXX" aria-label="${esc(txt("sync.enter"))}"><button class="btn" data-s="join">${esc(txt("sync.join"))}</button></p></details>`
    : `<p>${esc(txt("sync.code"))} <b class="synccode">${showCode(S.code)}</b></p>
      <p class="small soft">${esc(S.busy ? txt("sync.busy") : when ? txt("sync.done", { when }) : "")} ${esc(txt("sync.keep"))}</p>
      <p class="tools"><button class="btn" data-s="qr" aria-expanded="${S.qr}">${esc(txt("sync.qr"))}</button><button class="btn" data-s="link">${esc(txt("sync.link"))}</button><button class="btn" data-s="now"${S.busy ? " disabled" : ""}>${esc(txt("sync.now"))}</button></p>
      ${S.qr ? `<figure class="qr">${qrSvg(linkOf(S.code))}<figcaption class="small soft">${esc(txt("sync.qrnote"))}</figcaption></figure>` : ""}
      <details><summary>${esc(txt("sync.more"))}</summary><p class="small soft">${esc(txt("sync.offnote"))} <a href="${privacy}">${esc(txt("sync.privacy"))}</a></p>
        <p class="tools"><button class="btn" data-s="off">${esc(txt("sync.off"))}</button><button class="btn" data-s="drop">${esc(S.sure ? txt("sync.sure") : txt("sync.drop"))}</button></p></details>`)
    + offer + (say ? `<div class="note" role="status"><p>${esc(say)}</p>${S.error === "nocode" && S.maybe ? `<p><button class="btn" data-s="force">${esc(txt("sync.force"))}</button></p>` : ""}</div>` : "");
}
$("sync")?.addEventListener("click", async (e) => {
  const what = e.target.closest("[data-s]")?.dataset.s;
  if (!what) return;
  if (what !== "drop") S.sure = false;
  Object.assign(S, { error: "", say: null });
  if (what === "new") return syncNow(newCode());
  if (what === "join") { const code = readCode($("s-key").value); return code ? syncNow(code, true) : (S.error = "badcode", drawSync()); }
  if (what === "take") { const code = S.offer; S.offer = ""; return syncNow(code, true); }
  if (what === "now") return syncNow();
  // A code with no progress of this section: a typo, or a code made in another section. The reader knows which.
  if (what === "force") { const code = S.maybe; S.maybe = ""; return syncNow(code); }
  if (what === "qr") S.qr = !S.qr;
  if (what === "link") return navigator.clipboard.writeText(linkOf(S.code)).then(() => { S.say = () => txt("sync.linked"); drawSync(); }, () => { S.qr = true; drawSync(); });
  if (what === "off") { syncOff(); S.say = () => txt("sync.offed"); }
  if (what === "drop" && !S.sure) S.sure = true;
  else if (what === "drop") {
    const r = await ask(S.code, "DELETE").catch(() => ({ status: 0 }));
    if (r.status === 200) { syncOff(); S.say = () => txt("sync.dropped"); } else S.error = "offline";
    S.sure = false;
  }
  drawSync();
});
$("sync")?.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "s-key") $("sync").querySelector("[data-s=join]").click(); });
// A link with a code from another device: join it right away, or ask before leaving the code already here.
function offerCode(code) {
  if (!code || code === S.code || !syncable()) return;
  if (!S.code) return syncNow(code, true);
  S.offer = code;
  drawSync();
}
document.addEventListener("visibilitychange", () => { if (S.code && (document.hidden ? S.dirty : Date.now() - S.when > 3e4)) syncNow(); });
addEventListener("online", () => { if (S.code && (S.dirty || S.error)) syncNow(); });
if (S.code) syncNow();
