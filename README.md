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
| `web/base.js` | the store under the section's key, the language, light or dark, the words |
| `web/learn.js` | "I know it": what is known folds into one line, the steps of an item |
| `web/check.js` | the check: tap the words, pick the answer, build the steps in order; 65% hits, the time sets the next gap |
| `web/keep.js` | a copy of the progress as text, and sync by a code, one code for every section |
| `web/qr.js` | a QR code for the sync link, with no library |
| `web/core.css` | the look every section shares |
| `lang/<language>/core.toml` | the words of all of the above; a section's own words win |
| `learncore/` | the build: words of every language, the holes of the page, links for search engines |

## How a section uses it

The section's page has holes: `/*{{core}}*/` for these scripts, `/*{{app}}*/` for its own, `/*{{style}}*/`, `/*{{data}}*/null`. Its script defines one object, `Sec`, that says what there is to learn: the order of the items, the steps of each, the addresses to know in a step, the face of an address and its question. See the top of `web/learn.js`.

Python 3.11 or newer, nothing to install. Tests: `node --test tests/memory.test.js`.

## Licence

[MIT](LICENSE). The words in `lang/` are under CC BY 4.0, like the sections.
