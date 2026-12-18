/* Marks inside the texts of a section, one rule for every section:
     **words**          a key word that matters most: a strong underline. The number, the deciding fact, the result.
     *words*            a key word that matters less: a light underline. What helps to follow, not what to remember.
     [words](kind-id)   a link to a card that has an address (Sec.face(id)): a tap opens the card over the page.
   say(t) draws them, plain(t) takes them away (for options of a question and anything else that is not read as a text).
   And a question that is shown with its answer asks first: tryFirst(id, pick, body) shows the options, the answer after a pick. */
const REF = /\[([^\]]+)\]\(([a-z]+-[\w-]+)\)/g, STRONG = /\*\*([^*]+)\*\*/g, LIGHT = /\*([^*]+)\*/g;
const say = (t) => esc(t ?? "").replace(REF, (m, w, id) => `<a class="ref" href="#${id}" data-ref="${id}">${w}</a>`).replace(STRONG, '<u class="k1">$1</u>').replace(LIGHT, '<u class="k2">$1</u>');
const plain = (t) => (t ?? "").replace(REF, "$1").replace(STRONG, "$1").replace(LIGHT, "$1");

// A link in a text opens its card over the page, so the reader stays where they are.
const pop = document.body.appendChild(document.createElement("dialog"));
pop.className = "pop";
document.addEventListener("click", (e) => {
  const a = e.target.closest("a.ref"), f = a && Sec.face(a.dataset.ref);
  if (a && f) {
    e.preventDefault();
    pop.innerHTML = `<form method="dialog"><button class="btn flat close" aria-label="${esc(txt("ref.close"))}">✕</button></form><h3>${esc(f.name)}</h3>${f.back()}<p class="keeps">${keepButton(a.dataset.ref)}<a href="#${a.dataset.ref}">${esc(txt("ref.page"))}</a></p>`;
    pop.showModal();
    return;
  }
  if (e.target === pop || e.target.closest(".pop a[href], .pop [data-keep]")) pop.close();
});

/* Ask first, then show. pick = { right, options: [{ v, label, code? }] }, like a pick step of the check; body = the answer, drawn.
   Until a pick the answer is hidden; "Show the answer" skips the question. What was picked stays until the page is reloaded. */
const TRIED = {}, TRIES = {};
function tryFirst(id, pick, body) {
  TRIES[id] = { pick, body };
  const at = TRIED[id], done = at !== undefined, right = done && pick.options[at]?.v === pick.right;
  // Picked, the options give way to the answer: only a wrong pick stays, struck out, so the answer is not far below.
  const opts = pick.options.map((o, i) => (done && (i !== at || right) ? "" : `<button class="btn${done ? " miss" : ""}" data-try="${esc(id)}" data-at="${i}"${done ? " disabled" : ""}>${o.code ? `<code>${esc(o.code)}</code>` : esc(plain(o.label))}</button>`)).join("");
  const said = !done ? "" : at < 0 ? "" : `<p class="small" role="status"><b>${esc(txt(right ? "try.right" : "try.wrong"))}</b></p>`;
  return `<div class="try" id="t-${esc(id)}">${opts ? `<div class="options">${opts}</div>` : ""}${done ? `${said}<div class="after">${body}</div>` : `<p class="small"><button class="linkish" data-try="${esc(id)}" data-at="-1">${esc(txt("try.show"))}</button></p>`}</div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-try]");
  if (!b || !TRIES[b.dataset.try]) return;
  const id = b.dataset.try;
  TRIED[id] = +b.dataset.at;
  $("t-" + id).outerHTML = tryFirst(id, TRIES[id].pick, TRIES[id].body);
  $("t-" + id).querySelector(".after")?.focus?.();
});
