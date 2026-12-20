# The recipe library

`recipe-library.json` holds **324 brewable recipes** — the whole DIY Dog
collection — already converted into the exact shape `js/model.js` describes.
0.7 MB on disk, about 150 KB over the wire once the server gzips it.

These are *library* recipes — a catalogue to browse and copy from. They are not
Joel's recipes. His own stay in the browser's storage on his device and never
appear in this repo.

Each recipe passes `validateRecipe()` from `js/model.js`, and `buildSteps()`
from `js/steps.js` turns every one of them into a complete 17-step brew day.
Those two checks are what `tools/recipe-library/` exists to re-run.

## What is in it

| | |
| --- | --- |
| Recipes | 324 |
| Source | DIY Dog — BrewDog's published collection, all of it |
| Styles | ipa 116, ale 103, stout 44, lager 27, sour 13, porter 11, wheat 10 |
| Methods | all 324 all-grain |
| Every recipe has | a real mash temperature and time, a timed hop schedule, one yeast, a fermentation temperature |
| The brewery's words | description, tip, tagline and food pairings on **all 324**; their finishing note ("twist") on 111 |
| Published numbers | ABV and first-brewed date on all 324; IBU and target gravities on 319 |
| Generated | a taste line and flavour tags on all 324 — ours, labelled as ours |

## Shape of the file

```json
{
  "schemaVersion": 1,
  "library": "Brew Station recipe library - the DIY Dog collection",
  "builtAt": "2026-12-20T00:00:00.000Z",
  "recipeCount": 324,
  "sources": [ { "name": "DIY Dog", "url": "...", "terms": "..." } ],
  "recipes": [ /* 324 recipe objects */ ]
}
```

A recipe object is exactly what `blankRecipe()` produces, plus these:

- `id` — always `lib_<style>_<hash>`, so a library recipe can never collide with
  one of Joel's (`r_...`) or with the four samples (`sample_...`). The hash comes
  from the recipe's own contents, so rebuilding the library gives the same id to
  the same recipe and importing twice cannot create duplicates.
- `source` — `"DIY Dog"`, for attribution.
- `description`, `tips`, `tagline`, `foodPairing` — the brewery's own published
  words. **On all 324.**
- `twist` — the brewery's published finishing note (late additions, barrel
  ageing), where the tip does not already say it. **On 111.**
- `abv`, `ibu`, `firstBrewed`, `targetOG`, `targetFG` — the published numbers.
  **ABV and first-brewed on all 324; IBU and gravities on 319** (the source
  records none for five recipes).
- `taste` — one generated line on how the beer should taste. **On all 324.**
- `flavour` — up to 14 flavour tags, strongest contributor first. **On all 324.**

The brewery's words and numbers are what make the library worth scrolling
through. The rest of this file explains where they come from, and why the
library is now this and not the 1,200-recipe mix it used to be.

## Why it is 324 and not 1,200

The first version of this library (November 2026) mixed three sources: DIY
Dog's recipes plus 960 scraped from the closed Brewtoad and Brewgr archives,
balanced to exactly 150 per style and half extract. The curation decision of
2026-12-19 dropped all of that: **real recipes with real prose and real mash
data matter more than recipe count**, the artificially enforced balance was
neither needed nor wanted, and 324 is plenty for a homebrewer.

The two archives carried nothing the library could use. The honest finding,
from sampling 4,000 recipes in each dump:

| Source | Recipe descriptions | Mash data | Licence |
| --- | --- | --- | --- |
| DIY Dog | **all 325 published** (median 232 characters), plus tips, food pairings, ABV, IBU and target gravities | real, as published | free to use and share, non-commercial |
| Brewtoad archive | **none at all** — the `NOTES` field is empty in 100% of the sample | invented defaults (152 °F / 60 min on every one) | none stated |
| Brewgr archive | 90% is the boilerplate "This recipe was exported from brewgr.com" | invented defaults | none stated |

DIY Dog is the only source with substance, so the library is DIY Dog only —
the whole collection, not a balanced slice of it. Nothing from the two
unlicensed dumps remains in the library at all.

## Something to read

### The published numbers

ABV, IBU, target gravities and the first-brewed date come straight from the
Punk API dataset and are shown in the recipe's "The published numbers" panel.
Where the source records none (five recipes have no IBU or final gravity), the
panel omits the line rather than guessing.

### The twist

111 recipes carry a `twist`: the brewery's published finishing note — late
additions ("Add chillies, cacoa and naga chillies to the cold conditioning")
or barrel ageing ("Aged in whisky barrels with raspberries, tayberries and
blackcurrants"). It is kept as its own field because it is often the
difference between the beer and a miss, and it is not always in the ingredient
list. Where the brewing tip already says it, the twist is not duplicated.

### The generated taste line

Every recipe also gets a `taste` line written from its own ingredients:

> Grapefruit, pine and resin from the hops, over a coffee and roast malt base,
> with fruity from the yeast.

This is our sentence about the recipe's facts, not the original brewer's words
— `fields.taste` in the JSON says so, and any screen showing it should not
imply otherwise. It is built by `tools/recipe-library/flavour.py`, which holds
a lexicon of what brewing ingredients taste like: 124 hop varieties, 69 yeast
strains and 91 malts, sugars and flavourings, all written out by hand from
ordinary brewing knowledge. Two weightings make the line say something useful
rather than something true but dull: **late hops beat early hops** (a dry hop
is pure aroma and scores six times; a 60-minute bittering charge scores once),
and **loud flavours beat the canvas** (half a pound of chocolate malt defines
a stout; nine pounds of pale malt is just the background).

With real prose on every recipe, the generated line is no longer the main
event: recipe cards show the brewery's tagline, and the detail screen leads
with the brewery's words. The taste line stays as a fallback and as extra
search surface.

## Searching it

`flavour` is what makes "something peachy" a workable search. Flavour in beer
comes mostly from which hops, which yeast and which malts — and those are
recorded for all 324 recipes. The tags are what the library build derives from
them. The brewery's own words are searchable too: tagline, description, tip,
twist and food pairings all go into the search blob, so "tiramisu" finds the
beer named after it and "vanilla" finds the one vanilla beans went into.

`tools/recipe-library/search-demo.mjs` is a working reference implementation —
about 40 lines, no dependencies, not wired into the app. Run it:

```bash
cd tools/recipe-library && node search-demo.mjs ../../data/recipe-library.json peachy
```

Three decisions in the search are worth keeping if it gets rebuilt, because
each one fixed a real wrong answer:

1. **Every query word must match.** `coffee stout` means stouts with coffee in
   them, not everything coffee-ish plus every stout.
2. **Words match on a shared stem, at most two letters off and never below
   four.** That is what makes `peachy` find `peach` and `smoky` find `smoke`
   without a stemmer. Both limits are load-bearing: cut further and
   `blackcurrant` erodes to `blac` and matches every black malt; drop the floor
   and `smoky` erodes to `smo` and matches `smooth`.
3. **Matches are anchored to the start of a word.** A plain substring search
   for `piney` finds "**Al**pine", and returns a page of beers with nothing
   piney about them.

At 324 recipes no search library is needed and none should be added. A plain
scan over 324 short strings finishes in well under a millisecond — faster than
a finger leaves the screen, on a Raspberry Pi as much as on a laptop. The one
thing worth doing is building each recipe's searchable text once when the
library loads, rather than on every keystroke; `searchableText()` in
`js/library.js` does that.

## Where it came from

| Source | Raw recipes | Terms |
| --- | --- | --- |
| [DIY Dog](https://github.com/samjbmason/punkapi) — BrewDog's published collection, via the Punk API dataset | 325 | "Free to use, replicate verbatim and share, but cannot be used for commercial purposes." |

### On the licence

DIY Dog's terms allow the recipes and the brewery's text to be used and shared
for non-commercial purposes, which is what this library is: a gift on a brew
station. If Brew Station ever became something sold or widely distributed, this
file is the first thing to revisit.

## How the recipes were chosen

All 325 published recipes, with the quality filter and the dedupe both turned
off (`keep_all` mode — the app's own validators are the only gate):

| Stage | Left |
| --- | --- |
| Raw files in the Punk API dataset | 325 |
| Converted, no filter, no dedupe | 325 |
| Excluded: **AB:19** — the source publishes an empty ingredient list for it (a blend of two barrel-aged imperial saisons whose component recipes BrewDog never published); the app cannot brew a recipe with nothing in it | **324** |

No dedupe was run on purpose. The collection's near-duplicate families — the
Russian Doll trilogy (pale, IPA and double, one recipe at three strengths),
the four Hello My Name Is double IPAs (same base, four fruit infusions), the
Paradox cask series (same stout, different barrels) — are deliberately kept:
they are different beers with different words, and "no two recipes look alike"
was a rule of the old balanced library, not of this one.

One classifier fix came out of the rebuild: the not-beer veto used to run
first, so "barley wine" and "aged in a red wine barrel" read as non-beer and
dropped every barrel-aged BrewDog recipe. It now only applies when nothing
else says beer (`map_style` in `tools/recipe-library/convert.py`).

## What the library does not know

- **Fermentation length** is a homebrew default (14 days; 21 for lagers and
  sours). BrewDog published the fermentation *temperature*, and that is used
  as published.
- **IBU and final gravity** are missing on 5 recipes because the source records
  none. The panels omit them rather than guessing.
- Mash temperatures and times are real on every recipe, as published. The
  152 °F / 60 min default only ever applied to the archive dumps, which are
  gone.

## How the app uses it

**It is wired in.** "Browse the library" on the Recipe Box opens it.

The one rule that shaped the design: **the library never goes into
`localStorage`.** The browser gives the whole app about 5 MB there, and this
file, however small, is a lot to make every start wait for. So it is loaded as
a file and held in memory, read-only, beside the box rather than inside it:

| Piece | What it does |
| --- | --- |
| `js/storage.js` | `loadLibrary()` fetches this file once and keeps it in memory. Still the only file that touches stored data, so that rule holds |
| `js/library.js` | The browse screen, the search, and the one library recipe screen |
| `index.html` | Two more screens, `screen-library` and `screen-libitem` |
| `service-worker.js` | Lists this file, so the whole library works with the Wi-Fi off |

Three details worth knowing if you change any of it:

- **The library is fetched on first use, not at launch.** Opening the browse
  screen is what triggers it; it says so while it waits.
- **Only a screenful of results is drawn at a time** (60, then "Show more").
- **"Add to my recipes" makes a copy**, with a fresh `r_...` id. From that
  moment it is an ordinary recipe: editable, deletable, brewable, and in his
  backups. The library's own original is untouched.

  The copy folds the brewery's words — tagline, description, tip, twist, food
  pairings — and the published numbers into the recipe's `notes`, because
  `notes` is a real recipe field the editor keeps, and drops the library-only
  fields (`flavour`, `taste`, `source`, and the metadata fields) that the
  editor would silently lose. `tests/library-copy.test.mjs` guards that
  folding.

## Rebuilding it

See `tools/recipe-library/README.md`. The pipeline is reproducible: one
checkout of the Punk API dataset and four commands produce this file from
scratch. The size is no longer a command-line argument — the library is the
whole collection, and the only judgement left in the build is the AB:19
exclusion, documented above.