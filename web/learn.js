/* Learning goes through the items of a section in one order, and through the same steps in each. A step has things to know:
   some are shared by many items (a block, a term, a pattern), some are its own. The reader says "I know it" once, and it folds everywhere.
   The section tells what there is, in one object Sec:
     Sec.path            the items in the order of learning
     Sec.steps(n)        the steps of an item, in order
     Sec.items(n, step)  the addresses to know in a step
     Sec.face(id)        { name, ask, back() } of an address, or null when it is not there any more
     Sec.question(id)    { name, ask, lead?, text?, figure?(Q), steps: [{ kind: words | pick | order, ... }] }, see check.js
     Sec.home(id)        where to learn it again
     Sec.group(id)       questions of one group are not asked twice in a row
     Sec.redraw()        draw what is on the screen again after "I know it"
     Sec.run(n)          optional: the values of one run of item n in Routine Run, see routine.js
     Sec.name(group)     optional: the name of an item, for a reminder, see remind.js */
let mind = null;                                                 // what is known, read once
const knownNow = () => (mind ??= store.get("known", {}));
function keepKnown(next, visit = true) {
  store.set("known", mind = next);
  if (visit) store.set("seen", today());
  remindLater();                                                 // the days of the reminders move with what is known
}
addEventListener("storage", (e) => { if (e.key === SECTION + ".known") mind = null; });      // another tab of this page

const exists = (id) => !!Sec.face(id);
const openIn = (n, step) => Sec.items(n, step).filter((id) => !knows(knownNow()[id]));
const doneIn = (n) => Sec.steps(n).filter((step) => !openIn(n, step).length);
const openStep = (n) => Sec.steps(n).find((step) => openIn(n, step).length);
const passed = (n) => !openStep(n);                              // every step is marked, the shared pieces too
const firstOpen = (list = Sec.path) => list.find(openStep);
const begun = (n) => Sec.steps(n).some((step) => Sec.items(n, step).some((id) => knownNow()[id]));
// What came back from the check unknown is shown only where it was learned.
const lostIn = (n) => (!begun(n) ? [] : Sec.steps(n).filter((step) => Sec.items(n, step).some((id) => knownNow()[id]?.box < 0)));

const before = {};                                               // taken back by mistake and said again: the gap stays as it was
function mark(ids, on) {
  const next = { ...knownNow() };
  for (const id of ids) {
    if (on) { if (!knows(next[id])) next[id] = before[id] ?? recall(undefined, true, today()); delete before[id]; }
    else { if (knows(next[id])) before[id] = next[id]; next[id] = recall(next[id], false, today()); }
  }
  keepKnown(next);
}

// The section changed what these are checked against: they start over from the first gap. What is not known stays as it is.
function restartKnown(ids) {
  const next = { ...knownNow() };
  for (const id of ids) if (next[id]) next[id] = restart(next[id], today());
  keepKnown(next, false);
}

/* the two small buttons under everything that has an address */
const keepInner = (id) => esc(knows(knownNow()[id]) ? txt("know.yes") : txt("know.mark"));
const keepButton = (id) => `<button data-keep="${id}" aria-pressed="${knows(knownNow()[id])}">${keepInner(id)}</button>`;
const tools = (id, keep = true) => `<p class="keeps">${keep ? keepButton(id) : ""}<button data-link="${id}">${esc(txt("know.link"))}</button></p>`;
// A part that can be known: open while it is not known, one line when it is. A tap on the line opens it again.
const block = (id, title, body, keep = true) => `<article class="share${knows(knownNow()[id]) ? " known" : ""}" id="b-${id}"><details${knows(knownNow()[id]) ? "" : " open"}><summary><b>${esc(title)}</b></summary><div class="in">${body}${tools(id, keep)}</div></details></article>`;
document.addEventListener("click", (e) => {
  const keep = e.target.closest("[data-keep]"), link = e.target.closest("[data-link]");
  if (keep) {
    const id = keep.dataset.keep, on = keep.getAttribute("aria-pressed") !== "true";
    mark([id], on);
    Sec.redraw(id, on);
    document.querySelector(`[data-keep="${id}"]`)?.focus({ preventScroll: true });
  }
  if (link) navigator.clipboard.writeText(location.href.replace(/#.*/, "") + "#" + link.dataset.link).then(() => txt("know.copied"), () => txt("know.nolink")).then((said) => {
    link.textContent = said;
    setTimeout(() => { link.textContent = txt("know.link"); }, 1600);
  });
});
