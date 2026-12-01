# The starter recipe library

`recipe-library.json` holds **1,200 brewable recipes**, already converted into the
exact shape `js/model.js` describes. 2.0 MB on disk, about 205 KB over the wire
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
| Reading material | a taste line and flavour tags on all 1,200; the brewery's own description and brewing tip on 240 |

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

A recipe object is exactly what `blankRecipe()` produces, plus these:

- `id` — always `lib_<style>_<hash>`, so a library recipe can never collide with
  one of Joel's (`r_...`) or with the four samples (`sample_...`). The hash comes
  from the recipe's own contents, so rebuilding the library gives the same id to
  the same recipe and importing twice cannot create duplicates.
- `source` — `"DIY Dog"`, `"Brewtoad archive"` or `"Brewgr archive"`, for attribution.
- `taste` — one generated line on how the beer should taste. **On all 1,200.**
- `flavour` — up to 14 flavour tags, strongest contributor first. **On all 1,200.**
- `description` and `tips` — the brewery's own published words. **On 240.**

The last three are what make the library worth scrolling through, and what makes
it searchable. The rest of this file explains where they come from, because the
answer is not the obvious one.

## Something to read

### What the sources actually carry

The honest finding, from sampling 4,000 recipes in each dump:

| Source | Recipe descriptions |
| --- | --- |
| Brewtoad | **None at all.** The `NOTES` field is empty in 100% of the sample |
| Brewgr | 90% is the boilerplate "This recipe was exported from brewgr.com". The remaining 10% is mostly process notes, links and personal asides, not tasting notes |
| DIY Dog | **All 325** have a description (median 232 characters) and a brewing tip, plus food pairings, ABV, IBU and target gravities |

So there was never 300,000 descriptions to decide about. There were 325, and
DIY Dog's terms allow them to be used and shared for non-commercial purposes.
All 240 DIY Dog recipes in the library carry theirs, in `description` and `tips`,
exactly as BrewDog published them.

Nothing was taken from the two unlicensed dumps beyond the facts already
described above. That is both the copyright-safe choice and, as the table shows,
very nearly the only choice available.

### The generated taste line

That would have left 80% of the library with nothing to read, which would look
broken. So every recipe also gets a `taste` line written from its own
ingredients:

> Grapefruit, pine and resin from the hops, over a coffee and roast malt base,
> with fruity from the yeast.

This is our sentence about the recipe's facts, not the original brewer's words —
`fields.taste` in the JSON says so, and any screen showing it should not imply
otherwise. It is built by `tools/recipe-library/flavour.py`, which holds a
lexicon of what brewing ingredients taste like: 123 hop varieties, 69 yeast
strains and 91 malts, sugars and flavourings, all written out by hand from
ordinary brewing knowledge.

Two weightings make the line say something useful rather than something true but
dull:

- **Late hops beat early hops.** A dry hop is pure aroma and scores six times; a
  60-minute bittering charge scores once, because by then the aroma has boiled
  off.
- **Loud flavours beat the canvas.** Half a pound of chocolate malt defines a
  stout; nine pounds of pale malt is just the background. So roast, coffee,
  smoke, chilli and sourness are promoted, and `bready` and `clean` are demoted.

Without the second rule, every stout in the library described itself as having a
"bready and caramel malt base". With it, all 150 lead with roast, coffee or
chocolate.

## Searching it

`flavour` is what makes "something peachy" a workable search. Flavour in beer
comes mostly from which hops, which yeast and which malts — and those *are*
recorded for all 1,200 recipes, even the ones with no prose. So the search looks
through the tags rather than through text the recipes do not have.

`tools/recipe-library/search-demo.mjs` is a working reference implementation —
about 40 lines, no dependencies, not wired into the app. Run it:

```bash
cd tools/recipe-library && node search-demo.mjs ../../data/recipe-library.json peachy
```

Real results, over the real library:

| Query | Recipes found | Time |
| --- | --- | --- |
| `peachy` | 286 | 2 ms |
| `coffee stout` | 154 | 1 ms |
| `banana clove` | 51 | 1 ms |
| `smoky` | 41 | 1 ms |
| `blackcurrant` | 57 | 1 ms |
| `coconut` | 6 | 2 ms |

Three decisions in there are worth keeping if the search gets rebuilt, because
each one fixed a real wrong answer:

1. **Every query word must match.** `coffee stout` means stouts with coffee in
   them, not everything coffee-ish plus every stout.
2. **Words match on a shared stem, at most two letters off and never below
   four.** That is what makes `peachy` find `peach` and `smoky` find `smoke`
   without a stemmer. Both limits are load-bearing: cut further and
   `blackcurrant` erodes to `blac` and matches every black malt; drop the floor
   and `smoky` erodes to `smo` and matches `smooth`.
3. **Matches are anchored to the start of a word.** A plain substring search for
   `piney` finds "**Al**pine", and returns a page of beers with nothing piney
   about them.

At 1,200 recipes no search library is needed and none should be added. A plain
scan over 1,200 short strings finishes in about a millisecond — faster than a
finger leaves the screen, on a Raspberry Pi as much as on a laptop. The one thing
worth doing is building each recipe's searchable text once when the library
loads, rather than on every keystroke; `searchableText()` in the demo does that.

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

## How the app uses it

**It is wired in.** "Browse the library" on the Recipe Box opens it.

The one rule that shaped the design: **the library never goes into
`localStorage`.** The browser gives the whole app about 5 MB there, and this
file is 2 MB. Pouring it in would spend nearly half of Joel's room on recipes
he did not write, and the browser would start refusing to save the ones he did.

So it is loaded as a file and held in memory, read-only, beside the box rather
than inside it:

| Piece | What it does |
| --- | --- |
| `js/storage.js` | `loadLibrary()` fetches this file once and keeps it in memory. Still the only file that touches stored data, so that rule holds |
| `js/library.js` | The browse screen, the search, and the one library recipe screen |
| `index.html` | Two more screens, `screen-library` and `screen-libitem` |
| `service-worker.js` | Lists this file, so the whole library works with the Wi-Fi off |

Three details worth knowing if you change any of it:

- **The library is fetched on first use, not at launch.** 2 MB is a lot to make
  every start wait for, when the screen Joel actually opens is his own recipes.
  Opening the browse screen is what triggers it; it says so while it waits.
- **Only a screenful of results is drawn at a time** (60, then "Show more").
  Building 1,200 cards to show him the first ten would make the iPad think
  about it.
- **"Add to my recipes" makes a copy**, with a fresh `r_...` id. From that
  moment it is an ordinary recipe: editable, deletable, brewable, and in his
  backups. The library's own original is untouched.

  The copy folds `description`, `tips` and `taste` into the recipe's `notes`,
  and drops `flavour` and `source`. That is deliberate. Those fields are not
  part of what a recipe *is*, so the editor does not know about them and would
  silently lose them the first time he saved a change. `notes` is a real recipe
  field, so the words survive.

## Rebuilding it

See `tools/recipe-library/README.md`. The pipeline is reproducible and the size is
a command-line argument, so a 500-recipe or a 5,000-recipe library is one run away
from the same 219,943-recipe pool.
