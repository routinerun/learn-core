# learn-core

The engine every section of [learn.routinerun.com](https://learn.routinerun.com) shares: what the reader knows, the check, the copy of the progress and sync between devices. A section adds its own data, words and pages on top.

A section takes it as a git submodule at `core/`:

```bash
git submodule add https://github.com/routinerun/learn-core core
```

## What is inside

| Path | What it does |
|---|---|
| `web/memory.js` | the gaps of 1, 3, 7, 16, 35 and 90 days, which questions to ask, the exam after two weeks away, the copy, sync with the server |
| `web/text.js` | the reader's free text looked at in the browser: hints such as "no number in the result" or "this looks like an email", and a short typed answer checked against one written before. Never a grade, nothing leaves the page |
| `web/vault.js` | the reader's own records, such as the stories of their work: kept in the browser, and on the sync server only sealed with a key made from the code in the browser |
| `web/base.js` | the store under the section's key, the language, light or dark, the words |
| `web/learn.js` | "I know it": what is known folds into one line, the steps of an item |
| `web/check.js` | the check: tap the words, pick the answer, build the steps in order, type a short answer, say it aloud on a timer; 65% hits, the time sets the next gap |
| `web/keep.js` | a copy of the progress as text, and sync by a code, one code for every section |
| `web/marks.js` | the marks of every text: `**strong**` and `*light*` key words, `[words](kind-id)` links that open a card over the page; and `tryFirst`, a question shown with its answer that asks first. `learncore.marks` checks them |
| `web/routine.js` | Routine Run, optional: "Add to Routine Run" with a QR of the App Clip, "Repeat this in Routine Run" for one item, the way back to a run and its score. Shows nothing until the section gives the routine's links |
| `web/remind.js`, `web/sw.js` | reminders in this browser through the Routine Run relay, for a reader without the app. Off unless the section turns them on |
| `web/qr.js` | a QR code for the sync link, with no library |
| `web/core.css` | the look every section shares |
| `lang/<language>/core.toml` | the words of all of the above; a section's own words win |
| `learncore/` | the build: words of every language, the holes of the page, links for search engines |

## How a section uses it

The section's page has holes: `/*{{core}}*/` for these scripts, `/*{{app}}*/` for its own, `/*{{style}}*/`, `/*{{data}}*/null`. Its script defines one object, `Sec`, that says what there is to learn: the order of the items, the steps of each, the addresses to know in a step, the face of an address and its question. See the top of `web/learn.js`.

Routine Run and reminders: the section puts `learncore.routine(site)` into `D.section` (its `kb/site.toml` `[routine]` with a link per language, `name`, `clip`, `beta`, and `reminders = true`), defines `Sec.run(n)` and `Sec.name(group)`, places `#rr-back`, `#rr-add` and `#remind` in its page and `runBox(n)` on an item, calls `drawRoutine()` and `drawRemind()` when it draws, and calls `learncore.worker(out, site)` in its build. See the top of `web/routine.js` and `web/remind.js`.

A section with records of the reader's own sets `vault: true` in `D.section`, keeps them with `vaultPut(id, value)`, `vaultGet(id)`, `vaultAll()`, `vaultDrop(id)`, and puts a checkbox `#c-vault` next to the copy if the reader may take them into it. When what a question is checked against changes, `restartKnown(ids)` sends it back to the first gap.

How strong the seal is: the key comes from the 12-character code (60 bits), and the server keeps a SHA-256 fingerprint of that code. Whoever stole the database and could try 2^60 codes could open the records too; nobody else can.

Python 3.11 or newer, nothing to install. Tests: `node --test tests/*.test.js`.

## Licence

[MIT](LICENSE). The words in `lang/` are under CC BY 4.0, like the sections.
