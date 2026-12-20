# Rebuilding the recipe library

These scripts turn BrewDog's published DIY Dog collection into
`data/recipe-library.json`. Nothing here ships with the app — it is a build
pipeline, kept so the library can be rebuilt from scratch.

Needs Python 3 (no packages) and Node (only for the checks and the search demo).

## Rebuilding the library

The library is the whole DIY Dog collection (see `data/LIBRARY-HANDOFF.md`).
One small checkout; the 3.5 GB of archive dumps the old pipeline needed are
not required any more:

```bash
git clone --depth 1 https://github.com/samjbmason/punkapi.git /tmp/punkapi
mkdir -p out
```

Convert every published recipe with the quality filter off — `keep_all` is
the fifth argument; without it the old quality floors apply:

```bash
python3 tools/recipe-library/convert.py "DIY Dog" json /tmp/punkapi/data out/diydog.jsonl keep_all
```

Sort A–Z and drop AB:19 — the source publishes an empty ingredient list for
it (a blend whose component recipes BrewDog never published), and the app
cannot brew a recipe with nothing in it:

```bash
python3 - <<'EOF'
import json
rows = [json.loads(l) for l in open('out/diydog.jsonl')]
rows = [r for r in rows if r['name'] != 'AB:19']
rows.sort(key=lambda r: r['name'].lower())
with open('out/library.jsonl', 'w') as f:
    for r in rows:
        f.write(json.dumps(r, ensure_ascii=False) + '\n')
print(len(rows), 'recipes')
EOF
```

Write the recipe file, then join the brewery's published words and numbers
and generate the taste line and flavour tags:

```bash
python3 tools/recipe-library/emit.py out/library.jsonl out/library.json
python3 tools/recipe-library/enrich.py out/library.json /tmp/punkapi/data data/recipe-library.json
```

## The old three-source build (historical)

The November 2026 library was a balanced 1,200-recipe pick from DIY Dog plus
the Brewtoad and Brewgr archives (3.5 GB of BeerXML dumps, a quality filter,
three dedupe passes and a 150-per-style pick). That build was retired on
2026-12-20: the two archives carried no prose and no licence, and the
curation decision was that real recipes with real words beat recipe count.
The scripts still support it — `dedupe.py` is unchanged, and `convert.py`
without `keep_all` still applies the quality floors — but nothing in the
current library comes from it.

## Checking it against the app's own rules

Both scripts import straight from `js/`, so they test the real rules rather than a
copy of them. Run them from this folder. Every recipe must pass both.

```bash
cd ~/brew-station/tools/recipe-library && node validate.mjs ../../data/recipe-library.json
```

```bash
cd ~/brew-station/tools/recipe-library && node steps-check.mjs ../../data/recipe-library.json
```

`validate.mjs` runs `validateRecipe()` from `js/model.js` over every recipe and
groups whatever it complains about. `steps-check.mjs` runs `buildSteps()` and
`waterPlan()` from `js/steps.js`, which is the stricter test: it proves each
recipe produces a brew day Joel could actually follow.

## Trying the search

`search-demo.mjs` is a reference implementation of searching the library, kept
here so whoever builds the browse screen can lift it rather than reinvent it.
It is not wired into the app. With no query it runs a set of examples:

```bash
cd ~/brew-station/tools/recipe-library && node search-demo.mjs ../../data/recipe-library.json
```

```bash
cd ~/brew-station/tools/recipe-library && node search-demo.mjs ../../data/recipe-library.json peachy
```

## What each script decides

- **`convert.py`** — unit conversions (litres to gallons, kg to pounds and
  ounces), BeerXML `TYPE` to the app's `extract` / `all-grain`, style names to
  the app's style buttons, and (unless `keep_all` is passed) the quality
  filter. It also writes the `notes` field from scratch and discards all prose
  from the source files; the prose goes back on in `enrich.py`, from the
  licensed source only. The not-beer veto only applies when nothing else says
  beer — "barley wine" is a beer style, and "aged in a red wine barrel" is a
  process, not a drink (that bug dropped every barrel-aged BrewDog recipe
  until 2026-12-20).
- **`dedupe.py`** — the three duplicate passes and the balanced pick, from the
  retired three-source build. Not run on the current library: the collection's
  variant families (Russian Doll, Hello My Name Is, Paradox) are kept on
  purpose. `norm_ing()` and `ing_fingerprint()` are where the "same
  ingredients" rule lives, if a future build wants it.
- **`emit.py`** — final ids, timestamps, source attribution and the wrapper
  object. Ids are content hashes, so the same recipe always gets the same id.
  The wrapper now carries DIY Dog as the only source.
- **`flavour.py`** — the lexicon: what 124 hop varieties, 69 yeast strains and 91
  malts and flavourings taste like, written out by hand. Also the two weightings
  that decide which flavours get mentioned — late hops over early ones, loud
  flavours like roast and smoke over the base malt behind them. Add a variety
  here and every recipe using it gains the tags on the next `enrich.py` run.
- **`enrich.py`** — applies the lexicon, writes the `taste` line, and joins the
  brewery's published words and numbers (description, tips, tagline, twist,
  food pairings, ABV, IBU, gravities, first brewed) onto each recipe by a
  loose form of the beer's name. It prints the coverage it achieved, which is
  the number to watch: all 324 should get tags and a taste line, and all 324
  should find their description.

`data/README.md` explains where the library came from, and why the search
works on flavour tags as well as on the brewery's own words.
