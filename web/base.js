/* The base of every section: the store, the reader's choices, light or dark, the words.
   The build puts the section's data into D: D.section = { key, site, sync }, D.lang = { en: {page: {...}, ...}, ru: {...} }. */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SECTION = D.section.key;
let saved = () => {};                                            // sync listens here, once it is on
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(SECTION + "." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(SECTION + "." + k, JSON.stringify(v)); } catch {} saved(k); },
  drop: (k) => { try { localStorage.removeItem(SECTION + "." + k); } catch {} },
};
const today = () => dayOf(new Date());

/* ---------- the reader's choices: the language, light or dark ---------- */
const langs = Object.keys(D.lang);
const known = (list, ...wishes) => wishes.find((w) => list.includes(w)) ?? list[0];
const U = { lang: known(langs, new URLSearchParams(location.search).get("lang"), store.get("lang", ""), ...navigator.languages.flatMap((l) => [l, l.split("-")[0]])) };
const dark = () => (U.theme ? U.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
const shade = () => { if (U.theme) document.documentElement.dataset.theme = U.theme; if ($("theme")) $("theme").textContent = dark() ? "☀" : "☾"; };
U.theme = known(["", "light", "dark"], store.get("theme", ""));
shade();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", shade);
$("theme")?.addEventListener("click", () => { store.set("theme", U.theme = dark() ? "light" : "dark"); shade(); });

/* ---------- words: all of them live in lang/, keys are always written out in full ---------- */
let X, plural;
// A word with {n} or {name} in it. A plural is a table {one, few, many, other}.
const fill = (t, args = {}) => (typeof t === "string" ? t : t[plural.select(args.n)] ?? t.other).replace(/\{(\w+)\}/g, (_, k) => (Array.isArray(args[k]) ? args[k].join(", ") : args[k] ?? `{${k}}`));
const txt = (key, args) => fill(key.split(".").reduce((o, k) => o?.[k], X.page) ?? key, args);
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
function setLang(lang) {
  U.lang = lang; X = D.lang[lang]; plural = new Intl.PluralRules(lang);
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll("[data-t]")) el.innerHTML = rich(txt(el.dataset.t));
  for (const el of document.querySelectorAll("*")) for (const a of el.getAttributeNames().filter((n) => n.startsWith("data-t-"))) el.setAttribute(a.slice(7), txt(el.getAttribute(a)));
  if ($("lang")) $("lang").value = lang;
}
setLang(U.lang);
$("lang")?.addEventListener("change", (e) => { store.set("lang", e.target.value); setLang(e.target.value); redraw(); });

/* ---------- small helpers that every section uses ---------- */
// The same shuffle for the same seed: a question looks the same until tomorrow.
const mixUp = (list, seed) => list.map((v, i) => [[...`${seed}/${i}/${typeof v === "string" ? v : v.v}`].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261) % 9973, v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const amongFour = (right, others, seed) => mixUp([right, ...mixUp(others, seed).slice(0, 3)], seed + "!");
const inDays = (n) => (n < 1 ? txt("learn.now") : n === 1 ? txt("learn.tomorrow") : txt("learn.days", { n }));
const dashes = (all, at, label) => `<div class="steps" role="img" aria-label="${esc(label)}">${Array.from({ length: all }, (_, k) => `<i class="${k < at ? "past" : k === at ? "now" : ""}"></i>`).join("")}</div>`;
let redraw = () => {};                                           // the section draws its page again after a change of language
