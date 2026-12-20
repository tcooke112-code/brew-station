# Library handoff brief

Paste this at the top of a new chat to work on the recipe library.
Everything below describes the data only — not the app screens.

---

## Session summary

**2026-12-20: the library was rebuilt as the whole DIY Dog collection.** The
user's curation decision (2026-12-19) was: real recipes with real prose and
real mash data matter more than recipe count; the artificially enforced
150-per-style balance was neither needed nor wanted; and unless other
reputable recipes could be found, use the DIY Dog ones. They could not be
found — the only alternatives are personal BeerXML stashes with vague licences
and GPL-licensed dumps, neither brewery-grade nor shareable — so the two
unlicensed archive dumps (960 recipes with no prose and invented mash data)
came out, the quality filter and the dedupe were turned off, and all 325
published BrewDog recipes were processed. 324 are in the library.

The rebuild also carries the brewery's full published metadata — description,
tip, tagline, twist, food pairings, ABV, IBU, target gravities, first-brewed
date — on every recipe, displays it in the app, and folds it into `notes` when
a recipe is copied into Joel's box.

The previous state, for history: a 1,200-recipe starter library from three
sources, balanced 150-per-style, with generated taste lines standing in for
prose on 80% of it. That version is in git history (commits `df76294` through
`a050870`); this file describes what is there now.

---

## Where the data lives

| Thing | Path | Notes |
|---|---|---|
| The library | `data/recipe-library.json` | 0.7 MB, 324 recipes |
| How it was made | `data/README.md` | Sources, licensing, the one exclusion |
| Build pipeline | `tools/recipe-library/` | Not shipped to the browser |
| Copy regression test | `tests/library-copy.test.mjs` | Guards the notes-folding on copy |

The library is **read-only**. It is held in memory, never written to
`localStorage`. Joel's own recipes are separate; copying a library recipe
into his box makes an independent copy.

---

## Shape of one recipe

Compact JSON, one object per recipe, inside the top-level `recipes` array.
The file also carries `schemaVersion`, `library`, `builtAt`,
`recipeCount`, `sources` and `fields`.

```
id             "lib_<style>_<8-hex>"   content hash — stable across rebuilds
name           recipe name as published
style          ale | ipa | lager | other | porter | sour | stout | wheat
method         all-grain (every library recipe is; the field stays for the
               app's shape)
batchGallons   5.28 on every recipe (BrewDog published 20 L)
mash           { tempF, minutes }      real, as published, on every recipe
boilMinutes    60 on every recipe
ingredients[]  { kind, amount, unit, name, atMinute }
                 kind = grain | extract | hop | yeast | other
                 atMinute = boil addition time, null for non-hops
fermentation[] { stage, days, tempF }  tempF real; days a homebrew default
notes          written by the converter
customSteps    [] on every library recipe
createdAt / updatedAt
source         "DIY Dog" on every recipe
description    the brewery's own words — on all 324
tips           the brewery's brewing tip — on all 324
tagline        the brewery's one-liner — on all 324
twist          the brewery's finishing note — on 111 (not where the tip
               already says it)
abv            published ABV — on all 324
ibu            published IBU — on 319 (source records none for 5)
firstBrewed    "04/2007" as published — on all 324
targetOG       1056 means 1.052 — on all 324
targetFG       on 319
foodPairing[]  the brewery's pairings — on all 324
taste          generated one-liner from the ingredients — on all 324
flavour        up to 14 searchable flavour tags — on all 324
```

`taste` and `flavour` are ours, inferred from hops, yeast and malts via the
hand-written lexicon (124 hops, 69 yeasts, 91 malts) in
`tools/recipe-library/flavour.py`. Everything else under "the brewery's" is
BrewDog's published words and numbers.

The `id` is a hash of the recipe's content, so **do not hand-edit ids**.
Deleting recipes is safe; renaming or changing ingredients makes the id no
longer match its content, which only matters if the pipeline is re-run.

---

## The curation decisions (2026-12-19/20, made by the user)

1. **No artificially enforced balance.** The 150-per-style and 600/600
   method splits were picker inventions, not the collection's shape. Gone.
2. **DIY Dog only.** It is the only source with substance: real prose and
   real mash data. The two archive dumps had zero usable prose, invented mash
   defaults, and no licence. No other reputable, shareable source with
   brewery-grade prose exists (checked 2026-12-19).
3. **Process everything, filter nothing.** All 325 published recipes go
   through the converter in `keep_all` mode; the quality floors and the
   dedupe are off; the app's own `validateRecipe()`/`buildSteps()` are the
   only gate.
4. **Result: 324.** The one exclusion is **AB:19** — the source publishes an
   empty ingredient list for it (a blend of two barrel-aged imperial saisons
   whose component recipes BrewDog never published). The app cannot brew a
   recipe with nothing in it. If a future dataset fills it in, it goes back
   in automatically on the next rebuild.

---

## What's in the 324

**By style** — ipa 116, ale 103, stout 44, lager 27, sour 13, porter 11,
wheat 10. No `other`: every recipe classified from BrewDog's own tagline.

**By method** — all 324 all-grain. BrewDog published homebrew recipes, all
all-grain; the extract half of the old library is gone.

**Metadata coverage** — description/tips/tagline/abv/firstBrewed/targetOG/
foodPairing on all 324; twist on 111; ibu and targetFG on 319.

**The variant families are kept on purpose.** The collection has near-duplicate
groups that the old blunt dedupe would have collapsed: the Russian Doll
trilogy (one recipe at pale/IPA/double strength), the four Hello My Name Is
double IPAs (same base, four fruit infusions), the Paradox cask series (same
stout, different barrels), Punk IPA and its whisky-cask-aged Storm, the
Jack Hammer / Hop Shot / Chili Hammer base, and others. They are different
beers with different words; "no two recipes look alike" was a rule of the old
balanced library, not of this one. If they ever read as clutter, the fix is
curation (drop specific names), not the pipeline.

**The odd names are real.** `AB:01`–`AB:25` are the Abstrakt series,
`Dog A`–`Dog G` are experimental stouts, `#Mashtag 2013` is a beer BrewDog
actually made. Verified against the Punk API source 2026-12-19.

---

## Known weaknesses — what is left after the rebuild

Most of the old cull list died with the rebuild: the `other` dumping ground
(gone — no `other` recipes), invented mash data (gone — all real), junk names
(gone — every name is BrewDog's own), repetitive generated notes (mitigated —
cards show the brewery's tagline, detail leads with their description), the
prose gap (gone — 100%), the artificial balance (gone).

What remains, all small:

1. **Fermentation length is a default** (14 days; 21 for lagers and sours).
   BrewDog published the temperature, which is used as published; the duration
   simply is not in the source.
2. **Five recipes lack IBU or final gravity** because the source records none.
   The panels omit them rather than guessing.
3. **The style filter shows an "Other" chip with zero results.** `STYLES` is
   shared with the Recipe Box's editor, so it is not library-specific; hiding
   empty chips in `js/library.js` is the fix if it bothers anyone.
4. **Every card says ALL-GRAIN.** True and redundant now that extract is gone;
   hiding the method badge when the library is uniform is a two-line change.
5. **Lexicon blind spots.** Any hop, yeast or malt outside `flavour.py`
   contributes nothing to `taste` or `flavour`. Pioneer was added 2026-12-20
   (it was the one recipe with no taste line). Add to `flavour.py` and re-run
   `enrich.py` to fix any other gap.

---

## How to validate changes to the data

From the repo root:

```bash
node tools/recipe-library/validate.mjs data/recipe-library.json
node tools/recipe-library/steps-check.mjs data/recipe-library.json
node --test tests/
```

These import the app's real validation and brew-step rules from `js/`, so they
test against what the app actually enforces rather than a copy. Every recipe
must pass all of them.

**If `data/recipe-library.json` changes, bump `CACHE_NAME` in
`service-worker.js`** (currently `brew-barn-v12`) or installed copies will
keep serving the old file. Adding a `.md` file does not need a bump — only
files the service worker precaches.

---

## How to rebuild it from scratch

Needs Python 3 (no packages) and Node. One small checkout and four commands —
the 3.5 GB of archive dumps the old pipeline needed are not required any more:

```bash
git clone --depth 1 https://github.com/samjbmason/punkapi.git /tmp/punkapi

python3 tools/recipe-library/convert.py "DIY Dog" json /tmp/punkapi/data out/diydog.jsonl keep_all
```

Then sort the rows A–Z by name and drop AB:19 (empty ingredient list in the
source — see `data/README.md`; a two-line Python one-liner, documented in
`tools/recipe-library/README.md`), write them to `out/library.jsonl`, and:

```bash
python3 tools/recipe-library/emit.py out/library.jsonl out/library.json
python3 tools/recipe-library/enrich.py out/library.json /tmp/punkapi/data data/recipe-library.json

cd tools/recipe-library && node validate.mjs ../../data/recipe-library.json
cd tools/recipe-library && node steps-check.mjs ../../data/recipe-library.json
```

`keep_all` is the fifth argument to `convert.py`: it skips the quality floors
in `finish()` and lets the app's validators be the only gate. Without it, the
old quality filter applies (kept for any future multi-source build).

---

## Licensing — matters if recipes are added or text is written

| Source | Terms | What was taken |
|---|---|---|
| DIY Dog | Free to use and share, **non-commercial only** | Everything, prose included |

The two archive dumps are no longer part of the library. If recipes are ever
added from anywhere else, check the licence first: DIY Dog's terms cover this
gift, and nothing else in the pipeline has a licence this clean. Do not
backfill descriptions from the unlicensed dumps; they carry no prose anyway.

---

## Terminology established

- **BeerXML** — the standard interchange format for brewing recipes; what the
  two archive dumps were in (now gone from the library)
- **keep_all** — the converter's no-quality-filter mode; the app's validators
  are the only gate
- **The twist** — the brewery's published finishing note (late additions or
  barrel ageing), its own field because it is not always in the ingredient list
- **Stemming** — truncating a search word so "peachy" also matches "peach";
  done by cutting at most 2 letters with a floor of 4, because deeper cuts
  made "blackcurrant" match every black malt
- **Precache** — the service worker downloading files up front so the app
  works offline; the list is `APP_FILES` in `service-worker.js`
- **PWA** — Progressive Web App; a website that installs to the home screen
  and runs offline
- **Fingerprint deduplication** — hashing a normalised ingredient set so
  recipes with the same ingredients collapse to one. Used by the old
  multi-source build; deliberately NOT run on this library
- **Catch-all bucket** — a style value used when classification fails; the old
  library's `other` (all Brewgr) and its `ale` catch-all. The new library has
  no `other` recipes at all

---

## Constraints that stay in force

- Only `js/storage.js` may touch `localStorage`
- `.gitignore` excludes `*backup*.json`, `*recipes*.json`, `brew-barn-*.json` — Joel's own recipes must never reach the public repo
- Develop on a branch off `main` (the library rebuild lives on
  `library/diy-dog-rebuild`); pushing to `main` needs explicit permission each time
- Change a precached file → bump `CACHE_NAME`