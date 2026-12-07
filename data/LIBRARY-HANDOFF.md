# Library handoff brief

Paste this at the top of a new chat to work on the recipe library.
Everything below describes the data only — not the app screens.

---

## Session summary

Built a 1,200-recipe starter library for Brew Station from three public
brewing archives, deduplicated it, and added generated tasting notes and
searchable flavour tags so the library can be browsed and searched by
taste as well as by style. The data file, a browse/search screen, and the
build pipeline are all merged to `main` (commit `a050870`).

The remaining work on the data is **curation**: 1,200 is a machine-picked
set, and a good number of them are not worth Joel's scroll time.

---

## Where the data lives

| Thing | Path | Notes |
|---|---|---|
| The library | `data/recipe-library.json` | 2.03 MB, ~205 KB gzipped, 1,200 recipes |
| How it was made | `data/README.md` | Sources, licensing, the selection funnel |
| Build pipeline | `tools/recipe-library/` | Not shipped to the browser |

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
method          all-grain | extract
batchGallons   4.7 – 5.75
mash           { tempF, minutes }  or null
boilMinutes    30 | 45 | 60 | 90
ingredients[]  { kind, amount, unit, name, atMinute }
                 kind = grain | extract | hop | yeast | other
                 atMinute = boil addition time, null for non-hops
fermentation[] { stage, days, tempF }
notes          written by the converter, not by a brewer
customSteps    [] on every library recipe
createdAt / updatedAt
```

### The five fields added on top of the app's normal recipe shape

| Field | Coverage | What it is |
|---|---|---|
| `source` | 1,200 | Which archive it came from |
| `taste` | 1,200 | **Generated** one-line tasting note, derived from the ingredients |
| `flavour` | 1,200 | Up to 14 searchable flavour tags, strongest contributor first |
| `description` | **240** | The brewery's own published description — DIY Dog only |
| `tips` | **240** | The brewery's own brewing tip — DIY Dog only |

`taste` and `flavour` are mine; `description` and `tips` are the
brewery's words. Nothing in `taste` or `flavour` came from a human
taster — they are inferred from hops, yeast and malts via a hand-written
lexicon (123 hops, 69 yeasts, 91 malts) in
`tools/recipe-library/flavour.py`.

The `id` is a hash of the recipe's content, so **do not hand-edit ids**.
Deleting recipes is safe; renaming or changing ingredients makes the id
no longer match its content, which only matters if the pipeline is re-run.

---

## What's in the 1,200

**By style** — exactly 150 each: `ale`, `ipa`, `lager`, `other`,
`porter`, `sour`, `stout`, `wheat`

**By method** — 600 all-grain, 600 extract

**By source**
- DIY Dog — 240 (BrewDog's published collection; the only ones with real prose and real mash data)
- Brewtoad archive — 809 (site shut down 2018)
- Brewgr archive — 151 (site shut down January 2026)

**Ingredient density** — fermentables: 1 / 5 / 11 (min / median / max).
Hop additions: 1 / 4 / 20. Every recipe lists a yeast.

**Flavour vocabulary** — 116 distinct tags. Most common: floral (947),
spicy (803), clean (720), crisp (718), citrus (690), caramel (649),
herbal (609), earthy (565), malty (544), grapefruit (527).
The long tail is where the interesting searches are: peach (283),
apricot (266), mango (167), blackcurrant (54), passionfruit (133),
campfire (31), barnyard (41), mojito (21), lemongrass (20).

---

## Known weaknesses — the cull list

Ranked by how much they hurt the browsing experience.

### 1. The `other` bucket is a dumping ground — 150 recipes
All 150 `other` recipes are from the Brewgr archive, and **all 151
Brewgr recipes** landed there. Brewgr's dump has no usable style field,
so the keyword classifier had nothing to work from. Many are obviously
classifiable from their name and taste — "Aliso Pilz" is a lager, "All
Chinhook all the time" is an IPA. This is the biggest single
improvement available and it is fixable by reclassifying from name +
flavour tags rather than by deleting.

### 2. 960 recipes have invented mash and fermentation figures
Only DIY Dog's 240 carry real mash data. The other 960 got defaults
from the converter; 360 of them carry the exact default 152 °F / 60 min.
The grain bills, hops, amounts and timings are genuine — the
temperatures and durations largely are not. Either accept them as
sensible starting points or strip `mash`/`fermentation` from
non-DIY-Dog recipes so the app shows nothing rather than something wrong.

### 3. Junk names — 183 recipes carry at least one flag
Overlapping counts, union is 183 of 1,200:

| Flag | Count | Examples |
|---|---|---|
| "clone" in the name | 64 | `A Zombie Dust Clone`, `AB Clone` |
| Vendor / kit names | 63 | `AHS American Pale Ale`, `AnteK HT BYO clone` |
| Under 8 characters | 43 | `AA Anon`, `AB:01` |
| 4+ digits | 20 | `#Mashtag 2013`, `American White Dec 2018` |
| ALL CAPS | 10 | `AB:01`, `AB:12` |

Spread across styles: ale 38, other 32, porter 30, ipa 24, stout 21,
lager 16, wheat 13, sour 9.

### 4. The generated tasting notes repeat
855 distinct `taste` lines across 1,200 recipes. The template is always
"X, Y and Z from the hops, over a P and Q malt base." The worst offender
appears 18 times verbatim. Scrolling 1,200 of these will feel mechanical.
Options: vary the sentence templates, drop `taste` where `description`
exists, or shorten it to a tag strip and let `flavour` do the work.

### 5. Only 240 of 1,200 have real prose
The DIY Dog subset is clearly the strongest material — brewery
descriptions, brewing tips, real mash figures. It is also unevenly
distributed: ale 75, ipa 75, stout 36, lager 25, porter 10, sour 10,
wheat 9, other 0. Weighting the library toward DIY Dog would raise
quality but break the 150-per-style balance.

### 6. The style balance is artificial
Exactly 150 per style and exactly 600/600 all-grain/extract were forced
by the picker, not found in the data. `ale` is a catch-all for anything
that didn't match a more specific keyword. If balance doesn't matter,
dropping that constraint frees up slots for better recipes.

### 7. Thin recipes
24 recipes have a single fermentable; 6 have a single hop addition.
Some are legitimately single-malt or single-hop beers, some are just
incomplete submissions. Worth eyeballing.

### 8. Lexicon blind spots
Any hop, yeast or malt outside the lexicon contributes nothing to
`taste` or `flavour`. No recipe ended up with fewer than 4 tags, so
nothing is empty, but an unusual ingredient may be silently ignored.
Adding to `flavour.py` and re-running `enrich.py` fixes a gap.

---

## How the 1,200 were chosen

```
425,090  raw recipes across three archives
318,098  survived conversion and the quality filter
313,331  after removing exact duplicates
234,578  after removing recipes sharing a name
219,943  after removing recipes with identical ingredient sets
  1,200  balanced pick, highest-scoring per style/method bucket
```

Deduplication fingerprints each recipe by a SHA-1 of its normalised
ingredient-name set, so near-identical beers were already removed.
Scoring favoured complete data, plausible quantities and recognisable
ingredients.

---

## Time-sensitive: the 219,943-recipe pool

The deduplicated pool (`all-unique.jsonl`, in this session's scratchpad)
**is not in the repository.** The scratchpad is session-specific and
gets cleared.

That means: once this session's scratchpad is gone, swapping culled
recipes for fresh ones requires re-running the pipeline from the three
source clones (~3.5 GB of downloads), per
`tools/recipe-library/README.md`.

If replacements are wanted, say so and a candidate pool — the next few
thousand ranked recipes — can be committed to the repo before that
happens. It is cheap now and expensive later.

---

## Licensing — matters if recipes are added or text is written

| Source | Terms | What was taken |
|---|---|---|
| DIY Dog | Free to use and share, **non-commercial only** | Everything, prose included |
| Brewtoad archive | No licence stated | Factual data only — ingredients, amounts, timings. No prose. |
| Brewgr archive | No licence stated | Factual data only. No prose. |

Brewtoad's notes fields were 100% empty and Brewgr's were ~90%
boilerplate, so discarding their prose cost almost nothing. Do not
backfill descriptions from those two sources.

---

## How to validate changes to the data

From the repo root:

```bash
node tools/recipe-library/validate.mjs data/recipe-library.json
```

```bash
node tools/recipe-library/steps-check.mjs data/recipe-library.json
```

These import the app's real validation and brew-step rules from `js/`,
so they test against what the app actually enforces rather than a copy.

**If `data/recipe-library.json` changes, bump `CACHE_NAME` in
`service-worker.js`** (currently `brew-barn-v7`) or installed copies
will keep serving the old file. Adding a `.md` file does not need a bump
— only files the service worker precaches.

---

## Terminology established

- **BeerXML** — the standard interchange format for brewing recipes; what the two archive dumps were in
- **Fingerprint deduplication** — hashing a normalised ingredient set so recipes with the same ingredients collapse to one, regardless of name
- **Stemming** — truncating a search word so "peachy" also matches "peach"; done here by cutting at most 2 letters with a floor of 4, because deeper cuts made "blackcurrant" match every black malt
- **Precache** — the service worker downloading files up front so the app works offline; the list is `APP_FILES` in `service-worker.js`
- **PWA** — Progressive Web App; a website that installs to the home screen and runs offline
- **Catch-all bucket** — a style value used when classification fails; here `ale` and `other`

---

## Constraints that stay in force

- Only `js/storage.js` may touch `localStorage`
- `.gitignore` excludes `*backup*.json`, `*recipes*.json`, `brew-barn-*.json` — Joel's own recipes must never reach the public repo
- Develop on `claude/exciting-dijkstra-smodix`; pushing to `main` needs explicit permission each time
- Change a precached file → bump `CACHE_NAME`
