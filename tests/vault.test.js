// node --test tests/
const test = require("node:test"), assert = require("node:assert");
const M = require("../web/memory.js"), V = require("../web/vault.js");

test("sealed records open with the same code and section only", async () => {
  const vault = { "story-1": { at: 5, v: { title: "Rollback on Friday", r: "-40%" } } };
  const box = await V.seal(vault, "K7QM2XRA9DFE", "behavioral");
  assert.ok(!JSON.stringify(box).includes("Rollback"));
  assert.deepEqual(await V.unseal(box, "K7QM2XRA9DFE", "behavioral"), vault);
  assert.equal(await V.unseal(box, "K7QM2XRA9DFF", "behavioral"), null);
  assert.equal(await V.unseal(box, "K7QM2XRA9DFE", "system-design"), null);
  assert.equal(await V.unseal({ ...box, ct: box.ct.slice(0, -4) + "AAAA" }, "K7QM2XRA9DFE", "behavioral"), null);
});
test("of two records the later one stays, a deletion travels too", () => {
  const mine = { a: { at: 10, v: "mine" }, b: { at: 3, v: "old" } }, theirs = { a: { at: 9, v: "theirs" }, b: { at: 4, v: null }, c: { at: 1, v: "new" } };
  assert.deepEqual(M.joinVault(mine, theirs), { vault: { a: { at: 10, v: "mine" }, b: { at: 4, v: null }, c: { at: 1, v: "new" } }, took: 2 });
});
test("a copy carries the records when it has them, and joining counts them", () => {
  const line = JSON.stringify({ behavioral: 1, known: {}, seen: 3, vault: { "story-1": { at: 7, v: { t: "x" } }, "BAD ID": { at: 1, v: 1 }, "story-2": { at: -1, v: 1 } } });
  const got = M.readCopy(line, "behavioral");
  assert.deepEqual(got.vault, { "story-1": { at: 7, v: { t: "x" } } });
  assert.equal(M.joinCopy({ known: {}, seen: 3 }, got).took, 1);
  assert.equal("vault" in M.joinCopy({ known: {}, seen: 0 }, { known: {}, seen: 0 }), false);
});
test("a changed reference starts over, what is not known stays", () => {
  assert.deepEqual(M.restart({ box: 4, due: 150 }, 100), { box: 0, due: 101 });
  assert.deepEqual(M.restart({ box: -1, due: 90 }, 100), { box: -1, due: 90 });
});
test("sync meets with the records: the server gets them, theirs come back", async () => {
  let server = { known: { x: { box: 0, due: 5 } }, seen: 1, vault: { "story-9": { at: 2, v: "from phone" } } }, version = 1;
  const ask = async (method, data, v) => (method === "GET" ? { status: 200, data: server, version } : v === version ? ((server = data), { status: 200, version: ++version }) : { status: 409 });
  const got = await M.meet({ known: {}, seen: 2, vault: { "story-1": { at: 3, v: "from laptop" } } }, ask, (d) => M.readCopy(JSON.stringify({ behavioral: 1, ...d }), "behavioral"));
  assert.equal(got.status, 200);
  assert.deepEqual(Object.keys(server.vault).sort(), ["story-1", "story-9"]);
  assert.deepEqual(Object.keys(got.all.vault).sort(), ["story-1", "story-9"]);
});
