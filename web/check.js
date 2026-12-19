/* The check: it asks what is known. A question is a few steps, and every press is a hit or a miss: the reader never grades themself.
   The share of hits says whether the thing is still known, the time says how soon to ask again.
   Kinds of steps:
     words  tap the words of q.text that say the answer: marks = [{a, b}], near = words that speak of something else (no mistake), need = how many
     pick   one of the options: right = the value, options = [{ v, label, long?, code?, sub? }], why = said after the answer
     order  the options in the right order: right = [labels], options = [labels]
     type   a short answer typed in: right = what the reader wrote before, such as the number of their own story. Any form of
            the same numbers is right (sameAnswer in text.js). Two tries, then the answer is shown and the misses stay.
     aloud  say it aloud in `seconds` (120), then `reveal` opens (HTML the section has escaped) and the reader marks which of
            `items` they said. This is the one place where the reader grades themself: the answer is their own story, the page cannot hear it.
   A picture next to a step, such as a diagram with a hole, is q.figure(Q): the section draws it, Q says how far the reader is. */
const PASS = 65, WRONG = 2;                                      // per cent of hits that is enough; a wrong answer costs more than a wrong word

const ALOUD = 120;
const norm = (q) => 4 + (q.text ? q.text.length / 25 : 0) + q.steps.reduce((all, s) => all + (s.kind === "words" ? 5 : s.kind === "order" ? 5 * s.right.length : s.kind === "type" ? 6 + String(s.right).length / 5
  : s.kind === "aloud" ? 0.75 * (s.seconds ?? ALOUD) + 2 * s.items.length : 4 + s.options.reduce((sum, o) => sum + String(o.sub ?? o.label ?? o.code ?? o).length, 0) / 25), 0);      // seconds for somebody who knows
const paceOf = (q, seconds) => (seconds <= norm(q) ? "fast" : seconds <= 3 * norm(q) ? "even" : "slow");
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
let ticking = null;
function tick() {
  ticking ??= setInterval(() => {
    if (!Q.q || Q.over || !$("v-check").classList.contains("on")) { clearInterval(ticking); ticking = null; return; }
    if (document.hidden) return;
    Q.time++;
    if ($("k-time")) $("k-time").textContent = clock(Q.time);
    if (Q.talk !== null) {
      const left = (Q.q.steps[Q.step].seconds ?? ALOUD) - (Q.time - Q.talk);
      if (left > 0 && $("k-left")) $("k-left").textContent = clock(left);
      if (left <= 0) { Q.talk = null; Q.told = true; drawCheck(); $("k-step")?.focus({ preventScroll: true }); }
    }
  }, 1000);
}

const Q = { scope: null, list: [], i: 0, exam: false, done: [], q: null, step: 0, hits: 0, misses: 0, time: 0, over: null, found: [], used: [], wrong: [], other: [], asked: [], skipped: 0, talk: null, told: false, tries: 0 };
// scope = the addresses to ask from, for a check of one item or one pattern. Without it: what is due, and when nothing is, what waits the longest.
function startCheck(scope = null) {
  const known = Object.fromEntries(Object.entries(knownNow()).filter(([id]) => exists(id))), away = !scope && longAway(known, store.get("seen", 0), today());
  const list = scope ? mixed(oldest(Object.fromEntries(Object.entries(known).filter(([id]) => scope.includes(id)))).slice(0, SIZE), Sec.group)
    : away ? exam(known, Sec.group, today()) : sitting(known, Sec.group, today(), Q.asked);
  Object.assign(Q, { scope, list, i: 0, exam: away, done: [], skipped: 0 });
  openQuestion();
}
function openQuestion() {
  Object.assign(Q, { lang: U.lang, q: Q.list[Q.i] ? Sec.question(Q.list[Q.i]) : null, step: 0, hits: 0, misses: 0, time: 0, over: null, found: [], used: [], wrong: [], other: [], talk: null, told: false, tries: 0 });
  tick();
}
const share = () => Math.round((100 * Q.hits) / Math.max(1, Q.hits + Q.misses));

function drawCheck() {
  if (Q.q && !Q.over && Q.lang !== U.lang) openQuestion();      // another language of the page: the same question again
  if (Q.q && !Q.over) tick();
  const known = knownNow(), all = oldest(known).filter(exists), due = all.filter((id) => known[id].due <= today());
  $("k-title").textContent = Q.exam ? txt("check.exam") : txt("check.title");
  $("k-now").innerHTML = Q.q ? questionView() : Q.done.length || Q.skipped ? scoreOf(due.length) : `<p>${esc(txt("check.none"))}</p><p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a></p>`;
  $("k-all").hidden = !all.length || !!Q.q;
  $("k-list").innerHTML = Q.q ? "" : all.map((x) => { const f = Sec.face(x); return `<li><a href="#${Sec.home(x)}"><b>${esc(f.name)}</b><span class="small soft">${esc(f.ask)}</span></a><span class="small soft">${esc(inDays(known[x].due - today()))}</span></li>`; }).join("");
}

const overlap = (x, y) => x.a < y.b && y.a < x.b;
const marked = (text, marks) => { let out = "", from = 0; for (const m of [...marks].sort((x, y) => x.a - y.a)) { out += esc(text.slice(from, m.a)) + `<mark class="w">${esc(text.slice(m.a, m.b))}</mark>`; from = m.b; } return out + esc(text.slice(from)); };
// The text: on the step of the words every word can be pressed, after it the words that say the answer stay marked.
function statement(q) {
  const at = q.steps.findLastIndex((s, i) => i <= Q.step && s.kind === "words"), step = q.steps[at];
  if (!step || at < Q.step || Q.over) return `<p class="sheet">${marked(q.text, step?.marks ?? [])}</p>`;
  let out = "", from = 0;
  for (const { index: a, 0: word } of q.text.matchAll(/\S+/g)) {
    const b = a + word.length, i = step.marks.findIndex((m) => overlap(m, { a, b })), hit = Q.found.includes(i);
    out += esc(q.text.slice(from, a)) + (hit ? `<mark class="w">${esc(word)}</mark>` : `<button class="word${Q.wrong.includes(a) ? " miss" : Q.other.includes(a) ? " other" : ""}" data-word="${a}">${esc(word)}</button>`);
    from = b;
  }
  return `<p class="sheet words">${out}</p>`;
}
function stepView(step) {
  const miss = (v) => (Q.wrong.includes(v) ? " miss" : "");
  const head = step.title && step.title !== Q.q.ask ? `<h3>${esc(step.title)}</h3>` : "";
  if (step.kind === "type") return `${head}<p class="tools"><input id="k-type" class="answer" autocomplete="off" spellcheck="false" aria-label="${esc(step.title || txt("check.type"))}" placeholder="${esc(txt("check.type"))}"><button class="btn main" data-type>${esc(txt("check.typego"))}</button></p>${Q.tries ? `<p class="small miss-note" role="status">${esc(txt("check.typeno"))}</p>` : ""}`;
  if (step.kind === "aloud") {
    const seconds = step.seconds ?? ALOUD;
    if (Q.told) return `${head}<div class="reveal">${step.reveal}</div><p><b>${esc(txt("check.aloudtick"))}</b></p><div class="ticks">${step.items.map((item, i) => `<label><input type="checkbox" data-tick="${i}"> ${esc(item)}</label>`).join("")}</div><p class="tools"><button class="btn main" data-aloud="done">${esc(txt("check.aloudready"))}</button></p>`;
    if (Q.talk !== null) return `${head}<p class="talk" aria-live="off"><span id="k-left">${clock(Math.max(0, seconds - (Q.time - Q.talk)))}</span></p><p class="tools"><button class="btn main" data-aloud="stop">${esc(txt("check.aloudstop"))}</button></p>`;
    return `${head}<p>${esc(txt("check.aloud", { time: clock(seconds) }))}</p><p class="tools"><button class="btn main" data-aloud="go">${esc(txt("check.aloudgo"))}</button></p>`;
  }
  if (step.kind === "words") return `${step.title && step.title !== Q.q.ask ? `<h3>${esc(step.title)}</h3>` : ""}<p><b>${esc(txt("check.words"))}</b></p><p class="small soft">${esc(txt("check.left", { n: step.need - Q.found.length }))}</p>`;
  if (step.kind === "order") return `<h3>${esc(step.title)}</h3>${Q.found.length ? `<ol class="steps-how">${Q.found.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}<div class="options">${step.options.map((o, i) => (Q.used.includes(i) ? "" : `<button class="btn${Q.wrong.includes(i) ? (step.right.includes(o) ? " later" : " miss") : ""}" data-pick="${i}"><span>${esc(o)}${Q.wrong.includes(i) && step.right.includes(o) ? `<span class="small">${esc(txt("check.notyet"))}</span>` : ""}</span></button>`)).join("")}</div>`;
  return `${step.title === Q.q.ask ? "" : `<h3>${esc(step.title)}</h3>`}<div class="options">${step.options.map((o, i) => `<button class="btn${miss(i)}" data-pick="${i}"${Q.wrong.includes(i) ? " disabled" : ""}><span>${o.code ? `<code>${esc(o.code)}</code>` : o.long ? esc(o.label) : `<b>${esc(o.label)}</b>`}${o.sub ? `<span class="small">${esc(o.sub)}</span>` : ""}</span></button>`).join("")}</div>`;
}
// What has been answered already, in a line each.
const pastView = (q) => q.steps.slice(0, Q.step).filter((s) => s.kind === "pick" || s.kind === "type").map((s) => s.kind === "type" ? `<p class="past">✓ <span class="soft">${esc(s.title)}${/[?:.]$/.test(s.title) ? "" : ":"}</span> <b>${esc(s.right)}</b></p>` : (() => { const o = s.options.find((x) => x.v === s.right); return `<p class="past">✓ ${s.title === q.ask ? "" : `<span class="soft">${esc(s.title)}${/[?:.]$/.test(s.title) ? "" : ":"}</span> `}${o.code ? `<code>${esc(o.code)}</code>` : `<b>${esc(o.label)}</b>`}${s.why ? `. ${esc(s.why)}` : ""}</p>`; })()).join("");
function questionView() {
  const q = Q.q, id = Q.list[Q.i], at = txt("check.at", { n: Q.i + 1, all: Q.list.length }), row = knownNow()[id];
  const words = !Q.over && q.steps[Q.step].kind === "words", step = Q.over ? "" : `<div id="k-step" tabindex="-1">${stepView(q.steps[Q.step])}</div>`;                  // what to look for stands above the text
  const end = Q.over && `<div class="note" role="status"><p><b>${esc(Q.over.good ? txt("check.good", { share: share(), time: clock(Q.time) }) : txt("check.lost", { share: share(), need: PASS }))}</b></p>${Q.over.good ? `<p>${esc(`${Q.over.ahead ? txt("check.ahead") : txt("check." + Q.over.pace)} ${txt("check.next", { when: inDays(row.due - today()) })}`)}</p>` : `<div class="back">${q.back?.() ?? Sec.face(id).back()}</div>`}</div><p class="tools"><button class="btn main" data-next>${esc(txt("learn.further"))}</button></p>`;
  return `${dashes(Q.list.length, Q.i, at)}<p class="small soft counts"><span>${esc(at)}</span><span>${Q.hits + Q.misses ? esc(txt("check.share", { n: share() })) : ""}</span><span id="k-time">${clock(Q.time)}</span></p><article class="card"><p class="small soft">${esc(q.name)}</p><h2>${esc(q.ask)}</h2>${q.lead ? `<p>${rich(q.lead)}</p>` : ""}${words ? pastView(q) + step : ""}${q.text ? statement(q) : ""}${words ? "" : pastView(q) + (q.figure?.(Q) ?? "") + (end || step)}</article>${Q.over ? "" : `<p class="tools"><button class="btn flat" data-skip>${esc(txt("check.skip"))}</button></p>`}`;
}
function scoreOf(left) {
  const good = Q.done.filter(([, ok]) => ok).length, lost = Q.done.filter(([, ok]) => !ok).map(([id]) => id);
  return `<h2>${esc(Q.done.length ? txt("check.score", { n: good, all: Q.done.length }) : txt("check.skipped", { n: Q.skipped }))}</h2>${Q.done.length ? rrScore(Math.round((100 * good) / Q.done.length)) : ""}${Q.skipped && Q.done.length ? `<p>${esc(txt("check.skipped", { n: Q.skipped }) + ". " + txt("check.later"))}</p>` : ""}${!Q.done.length ? "" : lost.length ? `<p>${esc(txt("check.back"))}</p><ul class="lost">${lost.map((id) => { const f = Sec.face(id); return `<li><a href="#${Sec.home(id)}">${esc(f.name)}</a> <span class="small soft">${esc(f.ask)}</span></li>`; }).join("")}</ul>` : `<p>${esc(txt("check.clean"))}</p>`}${Q.exam ? `<p class="small soft">${esc(txt("check.spread"))}</p>` : ""}
    <p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a>${oldest(knownNow()).some(exists) ? `<button class="btn" data-more>${esc(left ? txt("check.more", { n: left }) : txt("check.again"))}</button>` : ""}</p>`;
}

/* a press */
function pressWord(step, a) {
  const b = a + Q.q.text.slice(a).match(/^\S+/)[0].length, i = step.marks.findIndex((m) => overlap(m, { a, b }));
  if (i >= 0) { if (!Q.found.includes(i)) { Q.found.push(i); Q.hits++; } return Q.found.length >= step.need; }
  if (step.near?.some((m) => overlap(m, { a, b }))) { if (!Q.other.includes(a)) Q.other.push(a); } else if (!Q.wrong.includes(a)) { Q.wrong.push(a); Q.misses++; }
  return false;
}
// A typed answer: right at once is a hit, a miss costs as a wrong option, and after the second the answer is shown and the step is over.
function pressType(step, said) {
  if (!String(said).trim()) return false;
  if (sameAnswer(said, step.right)) { Q.hits++; return true; }
  Q.misses += WRONG; Q.tries++;
  return Q.tries >= 2;
}
// Said aloud: each item the reader marks as said is a hit, each one left is a miss.
function pressAloud(step, what) {
  if (what === "go") { Q.talk = Q.time; return false; }
  if (what === "stop") { Q.talk = null; Q.told = true; return false; }
  const ticked = [...$("k-now").querySelectorAll("[data-tick]")].filter((b) => b.checked).length;
  Q.hits += ticked; Q.misses += step.items.length - ticked;
  return true;
}
function pressOption(step, i) {
  if (Q.wrong.includes(i) && step.kind !== "order") return false;
  if (step.kind === "order") {
    // By the place of the option, not its text: a sentence with the same word twice has two options of one text.
    if (Q.used.includes(i)) return false;
    if (step.options[i] !== step.right[Q.found.length]) { Q.misses++; Q.wrong = [i]; return false; }
    Q.found.push(step.options[i]); Q.used.push(i); Q.hits++; Q.wrong = [];
    return Q.found.length === step.right.length;
  }
  if (step.options[i].v === step.right) { Q.hits++; return true; }
  Q.wrong.push(i); Q.misses += WRONG;
  return false;
}
function press(done) {
  if (!done) return;
  Object.assign(Q, { step: Q.step + 1, found: [], used: [], wrong: [], other: [], talk: null, told: false, tries: 0 });
  if (Q.step < Q.q.steps.length) return;
  const id = Q.list[Q.i], good = share() >= PASS, pace = paceOf(Q.q, Q.time), ahead = knownNow()[id]?.due > today();
  keepKnown({ ...knownNow(), [id]: recall(knownNow()[id], good, today(), pace) }, !Q.exam);
  Q.done.push([id, good]); Q.asked.push(id);
  Q.over = { good, pace, ahead };
}
function nextQuestion() {
  Q.i++;
  if (Q.exam && Q.i === Q.list.length) keepKnown(spread(knownNow(), Q.done.filter(([, ok]) => !ok).map(([id]) => Sec.group(id)), Sec.group, today()));
  openQuestion();
}
$("k-now").addEventListener("click", (e) => {
  const on = (name) => e.target.closest(`[data-${name}]`), step = Q.q?.steps[Q.step], was = Q.step;
  if (on("more")) startCheck(Q.scope);
  else if (on("next")) nextQuestion();
  else if (on("skip")) { Q.skipped++; Q.asked.push(Q.list[Q.i]); nextQuestion(); }                // neither known nor forgotten: the record stays as it was
  else if (on("word")) press(pressWord(step, +on("word").dataset.word));
  else if (on("pick")) press(pressOption(step, +on("pick").dataset.pick));
  else if (on("type")) press(pressType(step, $("k-type").value));
  else if (on("aloud")) press(pressAloud(step, on("aloud").dataset.aloud));
  else return;
  if (on("type") || on("aloud")) {
    drawCheck();
    ($("k-now").querySelector(Q.over ? "[data-next]" : "#k-type, [data-aloud]") || $("k-step"))?.focus({ preventScroll: true });
    return;
  }
  const same = on("word") ? `[data-word="${on("word").dataset.word}"]` : on("pick") && Q.step === was ? `[data-pick="${on("pick").dataset.pick}"]` : "", moved = (on("word") || on("pick")) && (Q.step !== was || Q.over);
  drawCheck();
  if (!on("word") && !on("pick")) scrollTo(0, 0);
  const next = moved ? $("k-now").querySelector("#k-step, [role=status]") : null;
  if (next) next.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  ((same && $("k-now").querySelector(same)) || $("k-now").querySelector("[data-next]") || $("k-step"))?.focus({ preventScroll: true });              // not the first option: on a phone it would look like a hint
});
$("k-now").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "k-type") { e.preventDefault(); $("k-now").querySelector("[data-type]").click(); } });
