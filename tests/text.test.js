// node --test tests/
const test = require("node:test"), assert = require("node:assert");
const T = require("../web/text.js");

test("the same numbers in any form are the same answer", () => {
  assert.ok(T.sameAnswer("1.5k", "1500"));
  assert.ok(T.sameAnswer("1,5 тыс", "1 500"));
  assert.ok(T.sameAnswer("from 900 to 300 ms", "p95: 900 → 300ms"));
  assert.ok(T.sameAnswer("40 %", "40%"));
  assert.ok(T.sameAnswer("1,500,000", "1.5m"));
  assert.ok(!T.sameAnswer("300", "900 → 300"));
  assert.ok(!T.sameAnswer("45%", "40%"));
});
test("an answer without numbers is the same letters", () => {
  assert.ok(T.sameAnswer("  Ёлка ", "елка"));
  assert.ok(!T.sameAnswer("", ""));
});
test("ms and minutes are not millions", () => {
  assert.deepEqual(T.numbersIn("300ms, 5 min, 5m users, 3x"), [300, 5, 5e6, 3]);
});
test("lint finds what a story lacks", () => {
  const story = { s: "Our team had a slow release process that took two days every week and blocked everyone", t: "Make it faster", a: "We changed it", r: "It got better", l: "" };
  const keys = T.lint(story, [{ key: "number", has: "number", in: ["r"] }, { key: "short", share: [0, 0.2], of: ["s", "t"] }, { key: "action", share: [0.5, 1], of: ["a"] },
    { key: "lesson", has: "words", in: ["l"] }, { key: "we", we: 0.5 }, { key: "long", words: [0, 300] }]).map((n) => n.key);
  assert.deepEqual(keys, ["number", "short", "action", "lesson", "we"]);
});
test("private things are found, numbers of a story are not phones", () => {
  const found = T.lint({ a: "I wrote to ann@corp.com and called +1 (415) 555-0199; latency went from 1 200 000 to 300 000 requests" }, [{ key: "private", private: true }]);
  assert.deepEqual(found.map((n) => n.args.what), ["email", "phone"]);
});
