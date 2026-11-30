# Rebuilding the recipe library

These four scripts turn public BeerXML dumps into `data/recipe-library.json`.
Nothing here ships with the app — it is a one-off build pipeline, kept so the
library can be rebuilt at a different size or from a different source later.

Needs Python 3 (no packages) and Node (only for the two checks).

## 1. Fetch the sources

Roughly 3.5 GB of XML, so put them somewhere temporary rather than in the project.

```bash
mkdir -p /tmp/brew-sources && cd /tmp/brew-sources
```

```bash
git clone --depth 1 https://github.com/scheb/brewtoad-beer-recipes.git
```

```bash
git clone --depth 1 https://github.com/scheb/brewgr-beer-recipes.git
```

```bash
git clone --depth 1 https://github.com/samjbmason/punkapi.git
```

## 2. Convert each source

`convert.py <label> <xml|json> <folder> <output.jsonl>` reads every recipe file,
keeps the ones that survive the quality filter, and writes one JSON object per
line. The Brewtoad pass takes a few minutes; it uses every core it can find.

```bash
cd /tmp/brew-sources && mkdir -p out
```

```bash
python3 ~/brew-station/tools/recipe-library/convert.py "DIY Dog" json punkapi/data out/diydog.jsonl
```

```bash
python3 ~/brew-station/tools/recipe-library/convert.py "Brewgr archive" xml brewgr-beer-recipes/recipes out/brewgr.jsonl
```

```bash
python3 ~/brew-station/tools/recipe-library/convert.py "Brewtoad archive" xml brewtoad-beer-recipes/recipes out/brewtoad.jsonl
```

## 3. Remove duplicates and pick a balanced set

The last argument is how many recipes you want. It writes `library.jsonl` (the
pick) and `all-unique.jsonl` (the whole deduplicated pool, ~220,000 recipes), and
prints how many survived each pass.

```bash
python3 ~/brew-station/tools/recipe-library/dedupe.py out/diydog.jsonl out/brewtoad.jsonl out/brewgr.jsonl out 1200
```

## 4. Write the final file

```bash
python3 ~/brew-station/tools/recipe-library/emit.py out/library.jsonl ~/brew-station/data/recipe-library.json
```

## 5. Check it against the app's own rules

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

## What each script decides

- **`convert.py`** — unit conversions (litres to gallons, kg to pounds and
  ounces), BeerXML `TYPE` to the app's `extract` / `all-grain`, BJCP style names
  to the app's eight style buttons, and the quality filter. It also writes the
  `notes` field from scratch and discards all prose from the source files; see
  `data/README.md` for why that matters.
- **`dedupe.py`** — the three duplicate passes and the balanced pick. `norm_ing()`
  is where ingredient names are matched loosely, and `ing_fingerprint()` is the
  "same ingredients" rule. Loosen either one to keep more recipes.
- **`emit.py`** — final ids, timestamps, source attribution and the wrapper
  object. Ids are content hashes, so the same recipe always gets the same id.
