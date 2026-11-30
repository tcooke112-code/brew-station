# The starter recipe library

`recipe-library.json` holds **1,200 brewable recipes**, already converted into the
exact shape `js/model.js` describes. 1.6 MB on disk, about 115 KB over the wire
once the server gzips it.

These are *library* recipes — a catalogue to browse and copy from. They are not
Joel's recipes. His own stay in the browser's storage on his device and never
appear in this repo.

## What is in it

| | |
| --- | --- |
| Recipes | 1,200 |
| Styles | 150 each of IPA, lager, ale, stout, porter, wheat, sour and other |
| Methods | 600 all-grain, 600 extract |
| Batch sizes | 4.5–5.75 US gallons, chosen to suit a 5-gallon system |
| Every recipe has | a full grain or extract bill, a timed hop schedule, one yeast, and a fermentation plan |

Each recipe passes `validateRecipe()` from `js/model.js`, and `buildSteps()` from
`js/steps.js` turns every one of them into a complete 14–17 step brew day. Those
two checks are what `tools/recipe-library/` exists to re-run.

## Shape of the file

```json
{
  "schemaVersion": 1,
  "library": "Brew Station starter recipe library",
  "builtAt": "2026-11-30T00:00:00.000Z",
  "recipeCount": 1200,
  "sources": [ { "name": "...", "url": "...", "terms": "..." } ],
  "recipes": [ /* 1200 recipe objects */ ]
}
```

A recipe object is exactly what `blankRecipe()` produces, plus one extra field:

- `id` — always `lib_<style>_<hash>`, so a library recipe can never collide with
  one of Joel's (`r_...`) or with the four samples (`sample_...`). The hash comes
  from the recipe's own contents, so rebuilding the library gives the same id to
  the same recipe and importing twice cannot create duplicates.
- `source` — `"DIY Dog"`, `"Brewtoad archive"` or `"Brewgr archive"`, for attribution.

## Where it came from

| Source | Raw recipes | Terms |
| --- | --- | --- |
| [DIY Dog](https://github.com/samjbmason/punkapi) — BrewDog's published collection, via the Punk API dataset | 325 | "Free to use, replicate verbatim and share, but cannot be used for commercial purposes." |
| [Brewtoad archive](https://github.com/scheb/brewtoad-beer-recipes) — preservation dump of brewtoad.com, shut down 2018 | 330,790 | No licence stated |
| [Brewgr archive](https://github.com/scheb/brewgr-beer-recipes) — preservation dump of brewgr.com, shut down January 2026 | 93,975 | No licence stated |

### On the two unlicensed dumps

Both are archives of recipes that thousands of individual homebrewers posted to
sites that have since closed. Neither dump states a licence. Two things follow,
and both are already built into the converter:

1. **Only the facts were taken.** Ingredient names, amounts, timings,
   temperatures and batch sizes — the sort of list that carries no copyright.
   Every piece of prose in the source files was discarded: brewers' tasting
   notes, recipe descriptions, and the long encyclopaedia entries the sites
   attached to each hop variety. The `notes` field on a library recipe is
   written by the converter, not copied.
2. **This is fine for a gift and not obviously fine for a product.** A private
   recipe library on Joel's own brew station is a world away from publishing or
   selling one. DIY Dog's terms say non-commercial outright. If Brew Station ever
   became something sold or widely distributed, this file is the first thing to
   revisit.

## How the recipes were chosen

From 425,090 raw files down to 1,200:

| Stage | Left |
| --- | --- |
| Raw recipe files across the three sources | 425,090 |
| Converted cleanly and passed the quality filter | 318,098 |
| After dropping exact repeats | 313,331 |
| After dropping recipes that share a name | 234,578 |
| After dropping recipes that share an ingredient set | **219,943** |
| Balanced pick for this library | **1,200** |

**The quality filter** threw out about a quarter of the files: no yeast, no timed
hop addition, a zero-weight grain bill, a batch size outside 2–20 gallons, a boil
outside 20–240 minutes, junk names, and anything that was not beer (mead, cider,
seltzer).

**The duplicate rules** ran in three passes, strictest first. The third is the
one that does the real work: two recipes count as the same if they are built from
the same set of grains, hops and yeast, *however different their amounts and
timings are*. Ingredient names are matched loosely first, so `Cascade (US)`,
`US Cascade` and `Cascade Hops` all collapse together. That is a blunt rule — it
does throw away genuinely different beers that happen to share a shopping list —
but it is what guarantees no two recipes in the library look alike.

**The balanced pick** then took the 75 best-scoring recipes in each of the 16
style-and-method buckets. Scoring favoured a declared BJCP style, a hop schedule
with several additions, a batch size near 5 gallons, a 60 or 90 minute boil, and a
name that reads like a beer rather than a date.

## Two things the library does not know

Neither BeerXML dump carries a mash profile or a fermentation schedule — those
fields are simply absent from all 425,000 files. So, for recipes from those two
sources:

- **Mash** is a standard single infusion: **152 °F for 60 minutes**.
- **Fermentation** is **14 days at 68 °F**, or 21 days at 50 °F for lagers and
  21 days at 72 °F for sours.

Both are sensible homebrew defaults rather than the original brewer's intent, and
every affected recipe says so in its `notes`. The 240 DIY Dog recipes are the
exception: they carry real mash steps and a real fermentation temperature, and
those are used as published.

## Wiring it into the app

Nothing in `js/` reads this file yet — that is a deliberate stopping point, not an
oversight. The library wants a screen of its own, and it should **not** be poured
into `localStorage`: 1,200 recipes is roughly a third of the browser's whole
storage budget, and Joel's own recipes need that room.

The shape that fits the existing design:

1. `storage.js` gains a `loadLibrary()` that `fetch`es this file once and holds it
   in memory, read-only, alongside the box it already manages. It stays the only
   file that touches stored data, so the rule still holds.
2. A "Browse the library" screen filters it by the same style buttons the Recipe
   Box already uses.
3. "Copy to my recipes" calls the existing `addRecipe()`, giving the copy a fresh
   `r_...` id. From that moment it is Joel's: editable, deletable, exported in his
   backups.
4. `service-worker.js` adds `./data/recipe-library.json` to `APP_FILES` and gets a
   new `CACHE_NAME`, so the library works in the barn with the internet down.

Until step 1 exists, the file can also just be imported through the existing
backup screen — it is close enough to a backup's shape to be a quick way to see
real recipes in the app.

## Rebuilding it

See `tools/recipe-library/README.md`. The pipeline is reproducible and the size is
a command-line argument, so a 500-recipe or a 5,000-recipe library is one run away
from the same 219,943-recipe pool.
