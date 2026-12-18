/* The reader's free text, looked at in the browser: hints, never a grade. Nothing here leaves the page.
   lint(parts, rules)  -> [{ key, args }]: parts = { name: text }, such as the parts of a story; the section's words say each key.
   A rule is one of:
     { key, has: "number", in: [parts] }      no digit in these parts
     { key, has: "words", in: [parts] }       these parts are empty
     { key, share: [least, most], of: [parts] }   their share of all the words is outside the range
     { key, words: [least, most] }            all the words together, outside the range
     { key, we: most }                         "we" stands for more than this share of "I" and "we" together
     { key, private: true }                    an email, a phone, a link: say who and what by their role, not by their name
   sameAnswer(said, right) -> bool: a short answer typed by the reader, against one they wrote before. */
const I_WORDS = /^(i|me|my|mine|myself|i'm|i've|i'd|i'll|я|меня|мне|мной|мною|мой|моя|моё|мое|мои|моего|моей|моим|моих|моему|сам|сама)$/;
const WE_WORDS = /^(we|us|our|ours|ourselves|we're|we've|we'd|we'll|мы|нас|нам|нами|наш|наша|наше|наши|нашего|нашей|нашим|наших|нашему)$/;
const wordsOf = (text) => (String(text ?? "").toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{N}']+/gu) ?? []);
const PRIVATE_RE = [["email", /[\w.+-]+@[\w-]+\.[\w.-]+/g], ["link", /\bhttps?:\/\/\S+|\bwww\.\S+/g], ["phone", /\+?\d[\d ().-]{8,}\d/g]];

function privateIn(text) {
  const out = [];
  for (const [what, re] of PRIVATE_RE) for (const m of String(text ?? "").matchAll(re)) if (what !== "phone" || m[0].replace(/\D/g, "").length >= 10) out.push({ what, text: m[0] });
  return out;
}

function lint(parts, rules) {
  const words = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, wordsOf(v)])), all = Object.values(words).flat(), out = [];
  const join = (names) => (names ?? Object.keys(parts)).map((k) => parts[k] ?? "").join("\n");
  const count = (names) => (names ?? Object.keys(parts)).reduce((n, k) => n + (words[k]?.length ?? 0), 0);
  for (const r of rules) {
    if (r.has === "number" && !/\d/.test(join(r.in))) out.push({ key: r.key, args: {} });
    else if (r.has === "words" && !count(r.in)) out.push({ key: r.key, args: {} });
    else if (r.share && all.length) {
      const share = count(r.of) / all.length;
      if (share < r.share[0] || share > r.share[1]) out.push({ key: r.key, args: { n: Math.round(100 * share), least: Math.round(100 * r.share[0]), most: Math.round(100 * r.share[1]) } });
    } else if (r.words && all.length && (all.length < r.words[0] || all.length > r.words[1])) out.push({ key: r.key, args: { n: all.length, least: r.words[0], most: r.words[1] } });
    else if (r.we !== undefined) {
      const me = all.filter((w) => I_WORDS.test(w)).length, we = all.filter((w) => WE_WORDS.test(w)).length;
      if (we && we / (me + we) > r.we) out.push({ key: r.key, args: { me, we } });
    } else if (r.private) for (const found of privateIn(join(r.in))) out.push({ key: r.key, args: found });
  }
  return out;
}

// The numbers of a text, with "k", "тыс", "m", "млн" counted in: "1.5k", "1 500" and "1,5 тыс" are all 1500.
// A number glued to a word is its name, not its value: p95, v2, S3.
const NUMBER_TIMES = { k: 1e3, "к": 1e3, "тыс": 1e3, thousand: 1e3, m: 1e6, "м": 1e6, "млн": 1e6, million: 1e6, bn: 1e9, "млрд": 1e9, billion: 1e9 };
function numbersIn(text) {
  const plain = String(text ?? "").toLowerCase().replace(/(\d)[  ](?=\d{3}\b)/g, "$1").replace(/\b(\d{1,3})((?:,\d{3})+)\b(?![.,]\d)/g, (_, a, b) => a + b.replace(/,/g, ""));
  return [...plain.matchAll(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?)(?!\d)(?:\s*(k|к|тыс|thousand|m|м|млн|million|bn|млрд|billion)(?![\p{L}]))?/gu)].map((m) => +m[1].replace(",", ".") * (NUMBER_TIMES[m[2]] ?? 1));
}
// The right one has numbers: every one of them must be said, in any order and form. It has none: the same letters, any case.
function sameAnswer(said, right) {
  const want = numbersIn(right);
  if (!want.length) return wordsOf(said).join(" ").replace(/ё/g, "е") === wordsOf(right).join(" ").replace(/ё/g, "е") && !!wordsOf(right).length;
  const got = numbersIn(said);
  return want.every((n) => { const i = got.findIndex((x) => Math.abs(x - n) <= 1e-9 * Math.max(1, Math.abs(n))); return i >= 0 && got.splice(i, 1); });
}
if (typeof module !== "undefined") module.exports = { lint, sameAnswer, numbersIn, privateIn, wordsOf };
