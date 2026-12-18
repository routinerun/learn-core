// node --test tests/
const test = require("node:test"), assert = require("node:assert");
const M = require("../web/memory.js");

test("a first good answer waits a day, a forgotten one is due today", () => {
  assert.deepEqual(M.recall(undefined, true, 100), { box: 0, due: 101 });
  assert.deepEqual(M.recall({ box: 2, due: 100 }, false, 100), { box: -1, due: 100 });
});
test("a quick answer jumps over a gap, a slow one stays", () => {
  assert.equal(M.recall({ box: 1, due: 100 }, true, 100, "fast").box, 3);
  assert.equal(M.recall({ box: 1, due: 100 }, true, 100, "slow").box, 1);
});
test("a copy is read back from any text around it, under the key of its section", () => {
  const line = JSON.stringify({ "system-design": 1, known: { "url-shortener-reqs": { box: 1, due: 200 }, "bad id!": { box: 0, due: 1 } }, seen: 199 });
  const got = M.readCopy("My progress\n\n" + line + "\n", "system-design");
  assert.deepEqual(got, { known: { "url-shortener-reqs": { box: 1, due: 200 } }, seen: 199 });
  assert.equal(M.readCopy(line, "algorhythm"), null);
});
test("joining keeps the later answer", () => {
  const all = M.joinCopy({ known: { a: { box: 0, due: 10 } }, seen: 5 }, { known: { a: { box: 1, due: 20 }, b: { box: 0, due: 3 } }, seen: 9 });
  assert.deepEqual(all, { known: { a: { box: 1, due: 20 }, b: { box: 0, due: 3 } }, seen: 9, took: 2 });
});
test("a code reads aloud", () => {
  assert.equal(M.readCode("k7qm-2xra-9dfe"), "K7QM2XRA9DFE");
  assert.equal(M.readCode("short"), null);
});
