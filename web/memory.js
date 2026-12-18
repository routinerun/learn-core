/* What the reader knows. Everything that can be known has an address: a block, a term, a step of a problem. It is kept as {box, due}:
   box = which gap it is on, due = the day it is asked. box -1 = it was forgotten on the day `due` and is learned again. Days are whole numbers.
   Nothing here knows which section it serves: the section gives its key, and the addresses are its own. */
const REST = [1, 3, 7, 16, 35, 90];                            // days to wait, every good answer moves one to the right
const SIZE = 15;                                               // questions in one check
const EXAM = 30, AWAY = 14;                                    // questions in an exam, and after how many days away it comes

const dayOf = (date) => Math.floor((date - date.getTimezoneOffset() * 6e4) / 864e5);
const knows = (row) => row?.box >= 0;

// row = what was before, undefined for a new thing. good = it was recalled, or the reader has said "I know it" for the first time.
// pace = how quick the answer was: a fast one jumps over a gap, a slow one is right but stays on the same gap.
const JUMP = { fast: 2, even: 1, slow: 0 };
function recall(row, good, today, pace = "even") {
  if (!good) return { box: -1, due: today };
  if (!knows(row)) return { box: 0, due: today + REST[0] };
  if (row.due > today) return row;                               // ahead of its day: nothing is proved, the day stays
  // Recalled after a longer break than was asked for: the next gap is not shorter than that break, unless it took long.
  const waited = today - row.due + REST[row.box], box = Math.min(Math.max(row.box + JUMP[pace], pace === "slow" ? 0 : REST.findLastIndex((days) => days <= waited)), REST.length - 1);
  return { box, due: today + REST[box] };
}
// What it is checked against has changed, such as the numbers of the reader's own story: what is known starts over from the first gap.
const restart = (row, today) => (knows(row) ? { box: 0, due: today + REST[0] } : row);

// The order of questions: no group twice in a row if that can be helped.
function mixed(ids, group) {
  const rest = [...ids], out = [];
  while (rest.length) {
    const last = out.length ? group(out[out.length - 1]) : null, most = rest.find((x) => group(x) !== last && 2 * rest.filter((y) => group(y) === group(x)).length > rest.length);
    const from = most ? rest.indexOf(most) : rest.findIndex((x) => group(x) !== last);
    out.push(...rest.splice(Math.max(0, from), 1));
  }
  return out;
}
const oldest = (known) => Object.keys(known).filter((id) => knows(known[id])).sort((a, b) => known[a].due - known[b].due);
const dueNow = (known, today) => oldest(known).filter((id) => known[id].due <= today);
// When more is due than one check holds, it takes in turn what was learned last (on the smallest gap, it fades the fastest)
// and what was not asked for the longest time. What is known well waits.
function halves(due, known) {
  const fresh = [...due].sort((a, b) => known[a].box - known[b].box || known[a].due - known[b].due), out = new Set();
  for (let i = 0; out.size < Math.min(SIZE, due.length); i++) { out.add(fresh.find((id) => !out.has(id))); if (out.size < SIZE) out.add(due.find((id) => !out.has(id))); }
  return [...out].filter(Boolean);
}
// What to ask now. A check can be taken at any moment: when nothing is due, it asks what waits for the longest time. asked = what it has just asked, that goes last.
function sitting(known, group, today, asked = []) {
  const due = dueNow(known, today), all = oldest(known);
  return mixed(due.length ? halves(due, known) : [...all.filter((id) => !asked.includes(id)), ...all.filter((id) => asked.includes(id))].slice(0, SIZE), group);
}

// After a long break everything is due at once. The exam asks a little of everything: one thing from each group in turn.
const longAway = (known, seen, today) => seen > 0 && today - seen >= AWAY && dueNow(known, today).length > SIZE;
function exam(known, group, today) {
  const groups = {}, out = [];
  for (const id of dueNow(known, today)) (groups[group(id)] ??= []).push(id);
  for (let i = 0; out.length < EXAM && Object.values(groups).some((list) => list[i]); i++) out.push(...Object.values(groups).map((list) => list[i]).filter(Boolean));
  return out.slice(0, EXAM);
}
// What the exam did not get to is spread over the next days. The groups with a mistake go first.
function spread(known, lost, group, today) {
  const late = dueNow(known, today), first = late.filter((id) => lost.includes(group(id))), out = { ...known };
  [...first, ...late.filter((id) => !first.includes(id))].forEach((id, i) => { out[id] = { ...known[id], due: today + 1 + Math.floor(i / SIZE) }; });
  return out;
}

/* A copy of the progress: one text that a person and an assistant can read, with one line of data that the page reads back.
   The line starts with the key of the section: {"system-design": 1, ...}. */
const CARD = /^[a-z0-9]+(?:-[\w-]{1,80})?$/;                       // the address of a thing to know
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const copyMark = (key) => new RegExp(`\\{\\s*"${key.replace(/[^\w-]/g, "")}"\\s*:`);

// The data out of any text around it, or null. A copy comes from outside, so only what we know how to read gets in.
function readCopy(text, key) {
  const from = String(text).search(copyMark(key));
  let raw = null;
  for (let to = text.lastIndexOf("}"); from >= 0 && to > from && !raw; to = text.lastIndexOf("}", to - 1)) try { raw = JSON.parse(text.slice(from, to + 1)); } catch {}
  if (!raw) return null;
  const fits = (row) => !!row && (row.box === -1 || whole(row.box, REST.length - 1)) && whole(row.due, 1e5);
  const known = Object.fromEntries(Object.entries(raw.known && typeof raw.known === "object" ? raw.known : {}).filter(([id, row]) => CARD.test(id) && fits(row)).map(([id, { box, due }]) => [id, { box, due }]));
  return { known, seen: whole(raw.seen, 1e5) ? raw.seen : 0, ...(raw.vault ? { vault: vaultRows(raw.vault) } : {}) };
}

/* The reader's own records, such as their stories: { id: { at, v } }. at = when it was changed last, in ms; v = null once it was deleted,
   so that another device learns it. Only a section that has them keeps them; see vault.js for how they travel. */
const VAULT_ID = /^[a-z0-9][\w-]{0,80}$/;
const vaultRows = (x) => Object.fromEntries(Object.entries(x && typeof x === "object" && !Array.isArray(x) ? x : {})
  .filter(([id, r]) => VAULT_ID.test(id) && r && typeof r === "object" && Number.isSafeInteger(r.at) && r.at >= 0 && "v" in r).map(([id, r]) => [id, { at: r.at, v: r.v }]));
function joinVault(mine = {}, theirs = {}) {
  const vault = { ...mine };
  let took = 0;
  for (const [id, r] of Object.entries(theirs)) if (!vault[id] || r.at > vault[id].at) { vault[id] = r; took++; }
  return { vault, took };
}

// Nothing is lost: of two answers the later one stays.
function joinCopy(mine, theirs) {
  const day = (row) => row.due - (REST[row.box] ?? 0), known = { ...mine.known };
  let took = 0;
  for (const [id, row] of Object.entries(theirs.known)) if (!known[id] || day(row) > day(known[id])) { known[id] = row; took++; }
  const own = mine.vault || theirs.vault ? joinVault(mine.vault, theirs.vault) : null;
  return { known, seen: Math.max(mine.seen, theirs.seen), ...(own ? { vault: own.vault } : {}), took: took + (own?.took ?? 0) };
}

/* Sync: one progress on every device under a code, with no account. The server keeps versions; the page joins. */
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";                    // Crockford base32: no I, L, O, U, so a code reads aloud
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ABC[b & 31]).join("");
// What a person types: any case, dashes and spaces, O for 0, I and L for 1. Null when it is not a code.
function readCode(text) {
  const plain = String(text ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{12}$/.test(plain) ? plain : null;
}
const showCode = (code) => code.match(/.{4}/g).join("-");

// One meeting with the server: take what it has, give what it lacks, and try again when another device wrote in between.
// ask(method, data, version) -> { status, data, version }; read(data) -> a progress or null, the way readCopy reads a copy.
async function meet(mine, ask, read, fresh = false) {
  for (let tries = 0; tries < 4; tries++) {
    const got = await ask("GET");
    if (got.status === 404 && fresh) return { status: 404 };       // a code typed by hand that nobody saved: a typo, most likely
    if (got.status !== 200 && got.status !== 404) return { status: got.status };
    const theirs = got.status === 200 ? read(got.data) : null;
    const all = theirs ? joinCopy(mine, theirs) : { ...mine, took: 0 };
    if (theirs && !joinCopy(theirs, all).took && theirs.seen >= all.seen) return { status: 200, all, version: got.version };
    const put = await ask("PUT", { known: all.known, seen: all.seen, ...(all.vault ? { vault: all.vault } : {}) }, got.status === 200 ? got.version : 0);
    if (put.status === 200) return { status: 200, all, version: put.version };
    if (put.status !== 409) return { status: put.status };
    mine = all;                                                    // somebody wrote first: what was joined stays, and the next round adds theirs
  }
  return { status: 409 };
}
if (typeof module !== "undefined") module.exports = { recall, restart, vaultRows, joinVault, sitting, exam, longAway, spread, mixed, knows, dayOf, REST, SIZE, readCopy, joinCopy, newCode, readCode, showCode, meet };
