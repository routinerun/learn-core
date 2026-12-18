/* Routine Run: optional. It reminds and opens this page; without it everything works the same.
   The section gives D.section.routine, from its kb/site.toml [routine]:
     { en: <the routine's /r link>, ru: ..., name: { en, ru }, clip: { en, ru }, beta: <TestFlight> }
   and Sec.run(n) → the values of one run of item n, the ones the routine starts with, e.g. { problem: "1", title: "Two Sum" }.
   With no link for any language nothing of this shows. The page places (each one may be left out):
     <p id="rr-back" hidden><a class="wrap" href="routinerun://back" data-t="rr.back"></a></p>   when the page came from a run
     <div id="rr-add" class="rrbox" hidden></div>   "Add to Routine Run", with a QR of the App Clip for a computer
     ${runBox(n)}                                     "Repeat this item in Routine Run", where the section draws an item
   and calls drawRoutine() once its words are set. The check's score goes back to the run by itself. */
const RR = D.section.routine && Object.keys(D.lang).some((l) => D.section.routine[l]) ? D.section.routine : null;
const FROM_RR = new URLSearchParams(location.search).get("from") === "routinerun";
const RR_MARK = "https://learn.routinerun.com/routinerun.webp";
const rrIn = (t) => (typeof t === "string" ? t : t?.[U.lang] ?? t?.en ?? Object.values(t ?? {})[0] ?? "");
const rrAddLink = () => rrIn(Object.fromEntries(Object.keys(D.lang).map((l) => [l, RR[l]]).filter(([, v]) => v)));
const rrBeta = () => RR.beta ? `<p class="small soft">${esc(txt("rr.newer"))} <a href="${esc(RR.beta)}" target="_blank" rel="noopener">TestFlight</a></p>` : "";

// One run of the routine for one item (Routine Run 1.7): it asks "Do you remember?" less and less often.
// `add` is where to get the routine when the phone has none: newer builds add it and start the run, older ones ignore it.
function runLink(n) {
  const json = JSON.stringify({ routineRun: 2, run: { of: { name: rrIn(RR.name), add: rrAddLink() }, values: Sec.run(n) } });
  return "https://routinerun.com/s#d=" + btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// A run opens in the routine, and a phone without the routine does nothing with it. So until this browser has been to
// "Add to Routine Run", the button adds the routine; after either of the two it repeats the item.
const rrAdded = () => !!store.get("rradded", "");
function runBox(n) {
  if (!RR || !Sec.run) return "";
  const add = rrAddLink(), has = rrAdded();
  return `<div class="rrbox rrone" data-run="${esc(n)}"><a class="btn rrrun" href="${esc(has ? runLink(n) : add)}"><img class="ic" src="${RR_MARK}" alt="">${esc(txt("rr.one"))}</a>${has ? "" : `<p class="small soft">${esc(txt("rr.first", { name: rrIn(RR.name) }))} <a class="rradd" href="${esc(add)}">${esc(txt("rr.add"))}</a></p>`}${rrBeta()}</div>`;
}
function drawRoutine() {
  if ($("rr-back")) $("rr-back").hidden = !FROM_RR || !RR;
  const box = $("rr-add");
  if (!box) return;
  box.hidden = !RR;
  if (!RR) return;
  // From a computer the QR is the way to the phone: it opens a trial in the App Clip, nothing to install. On a phone, a link does the same.
  const clip = rrIn(RR.clip);
  box.innerHTML = `<a class="btn rrgo" href="${esc(rrAddLink())}"><img class="ic" src="${RR_MARK}" alt="">${esc(txt("rr.add"))}</a><p class="small soft">${esc(txt("rr.note", { name: rrIn(RR.name) }))}</p>${clip ? `<figure class="qr rrqr">${qrSvg(clip)}<figcaption class="small soft">${esc(txt("rr.qr"))}</figcaption></figure><p class="small rrtry"><a href="${esc(clip)}">${esc(txt("rr.try"))}</a></p>` : ""}${rrBeta()}`;
}
document.addEventListener("click", (e) => {
  if (!RR || rrAdded() || !e.target.closest(".rrgo, .rradd, .rrrun")) return;
  store.set("rradded", 1);
  setTimeout(() => { for (const box of document.querySelectorAll(".rrone[data-run]")) box.outerHTML = runBox(box.dataset.run); }, 500);     // after the link has gone out
});
// The end of a check opened from a run: the score goes back to it.
const rrScore = (pct) => (FROM_RR && RR ? `<p class="tools"><a class="btn main" href="routinerun://value?key=score&value=${pct}">${esc(txt("rr.score", { n: pct }))}</a></p>${rrBeta()}` : "");
