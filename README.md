# Working Dog Brewery

An offline-first brewing app: a recipe box, generated brew-day steps, and timers
that stay honest when the screen goes to sleep.

Built to run on a laptop and an iPad now, and on a Raspberry Pi in a wooden case
in a barn later.

## Running it

No build step, no dependencies. You need Python 3, which macOS already has.

```bash
python3 serve.py
```

Then open <http://localhost:8000>.

`serve.py` is the standard Python web server with one header added — *do not
cache this* — so a plain browser reload always shows the file as it is on disk.
Without that, you edit a file, reload, and see your old code with nothing
explaining why.

## How it is put together

| File | What it does |
| --- | --- |
| `index.html` | All seven screens, stacked; one is visible at a time |
| `styles.css` | The theme. Every colour, size and typeface is a named token at the top |
| `js/storage.js` | **The data layer.** The only file that touches browser storage |
| `js/model.js` | What a recipe is: the shape, the rules, the sample recipes |
| `js/steps.js` | Turns a recipe into the brew-day steps. The only file that knows brewing |
| `js/timer.js` | Time arithmetic and the alarm |
| `js/brewday.js` | The brew-day screen, resuming, and the screen wake lock |
| `js/ui.js` | Drawing the other screens |
| `js/backup.js` | Export to a file and import one back |
| `js/app.js` | Navigation, and wiring the buttons to the above |
| `service-worker.js` | Keeps a copy of the app on the device so it works offline |
| `data/recipe-library.json` | 1,200 ready-made recipes to browse and copy from |
| `js/library.js` | The library: browsing it, searching it, copying from it |
| `tools/recipe-library/` | The build pipeline that made the library file. Not shipped |

## The look

Green and yellow are the house colours, from the brief: Joel's John Deere nod,
and the livery working equipment has always worn. The brewery is named for a
Saint Bernard, so the dog is the maker's mark — in the top bar of the recipe
box and nowhere else. It is drawn in the page as SVG rather than loaded as a
file, in the theme's own colours, because yellow and cream *are* a Saint
Bernard's markings. The mark is a bust rather than a head: the brass collar
needs a neck to sit on, and on a head alone it floats under the chin and reads
as a bow tie. That `<svg class="mark">` block is the single source for the four
app icons as well, so changing the dog means regenerating them.

Three things carry the character, and each is a token you can change in one
place:

- **Brass.** The brief asks for "black iron or aged brass hardware", so brass
  is every rule, keyline and quiet label in the app. A recipe card is a stall
  nameplate: a dark plate with a brass line struck a few millimetres inside its
  edge, done with two inset shadows rather than an extra element.
- **Two typefaces, and one rule between them.** *Numbers are machine, words are
  hand.* Avenir Next Condensed takes the wordmark, headings, buttons and every
  number; Georgia takes prose. The condensed face is not only a look — it sets
  about 18% narrower than the uncondensed one, which is 18% more readable
  letter per inch for a brewer standing three feet away. Both ship with macOS
  and iPadOS, so nothing is fetched and the app still works with no internet.
- **Two radii, not one.** A plate is bolted flat and is nearly square
  (`--radius`); a button is a switch cap and is softer (`--radius-key`). The
  yellow buttons carry a struck edge below them that collapses as the cap
  travels down under a thumb — on a tablet there is no hover and through a
  glove there is no feel, so that travel is the only confirmation a wet hand
  gets that the press landed.

Two things are deliberately absent. Brew day has no siding texture behind it,
because it is the one screen read mid-task and a field of board seams behind a
step title costs more than it gives. And nothing is set in tracked-out capitals
except the wordmark and the two brew-day levers: headings are sentence case
with a brass rule carrying the boundary instead.

## Three rules

Three rules hold the thing together:

1. **Only `storage.js` touches `localStorage`.** Everything else asks it. When
   the data moves to the Raspberry Pi, one file is rewritten and nothing else
   changes. Check it still holds with `grep -rn localStorage js/`.

2. **Timers record when they end, not how much is left.** Anything else drifts
   when the app is closed, the lid shut, or the tablet asleep — and a boil that
   finishes ten minutes late is a ruined batch.

3. **Change a cached file, bump `CACHE_NAME` in `service-worker.js`.** Browsers
   compare that file byte for byte to decide whether to install a new version.
   If it has not changed they keep the old one, which keeps serving old copies
   of everything.

## Checks

```bash
python3 check-offline.py
```

Confirms the service worker's file list still matches what the app actually
loads — the `<link>` and `<script>` tags, the imports between js files, and
the data files those fetch at run time. Run it after adding any file: one
missing from that list means the app works online and breaks offline, which is
the worst way for it to break.

```bash
for f in js/*.js; do node --check "$f"; done
```

Catches syntax errors without opening a browser.

```bash
node --test tests/
```

Runs the brew-day regression tests — the TIME IS UP alarm, the addition
acknowledgments, and saved-timer restore. Node runs them itself; no
packages needed. Run them after any change to `js/timer.js` or
`js/brewday.js`.

## Joel's recipes are not in here

Recipes live in the browser's own storage on the device, never in this
repository. The only recipes in the code are four samples in `js/model.js`,
written for testing.

`.gitignore` also excludes anything matching `*backup*.json`, `*recipes*.json`
and `brew-barn-*.json`, so an exported backup saved into this folder by a
mis-aimed Save dialog cannot be committed by accident.

## The starter recipe library

`data/recipe-library.json` holds 1,200 brewable recipes — 150 in each of the
eight styles, half extract and half all-grain, all sized for a 5-gallon batch.
They were built from three public collections: BrewDog's DIY Dog, and
preservation dumps of Brewtoad and Brewgr, two recipe sites that have since
closed. 425,090 raw recipes in, 1,200 out, with no two sharing a name or an
ingredient list.

Every recipe carries a line on how it should taste and a set of flavour tags,
and the 240 from DIY Dog keep the brewery's own description and brewing tip. The
tags are what make "find me something peachy" work — see `data/README.md`, and
`tools/recipe-library/search-demo.mjs` for a 40-line search that needs no
library and answers in about a millisecond:

```bash
cd tools/recipe-library && node search-demo.mjs ../../data/recipe-library.json peachy
```

Every one passes `validateRecipe()` and produces a full brew day through
`buildSteps()`. Re-check that at any time:

```bash
cd tools/recipe-library && node validate.mjs ../../data/recipe-library.json
```

```bash
cd tools/recipe-library && node steps-check.mjs ../../data/recipe-library.json
```

Tap **Browse the library** on the Recipe Box to open it. Filter by style,
search by flavour, read one, and "Add to my recipes" makes a copy that is
Joel's — a fresh id, editable, brewable, and in his backups. The library's own
copy is untouched.

The library is held in memory, never in `localStorage`: the browser gives the
whole app about 5 MB there, and this file is 2 MB. Putting it in would crowd
out the recipes Joel writes himself, which are the ones that matter. It is
fetched the first time the screen is opened rather than at launch, and the
service worker keeps a copy on the device, so the whole thing — search included
— works in the barn with the Wi-Fi off.

`data/README.md` has where the recipes came from, what the licensing allows,
the two fields the source data could not supply, and the reasoning behind the
search.

## Browser console helpers

Open the console (Safari: enable the Develop menu in Settings → Advanced, then
`Option`+`Cmd`+`C`) and type `brew.help()`.

| Command | What it does |
| --- | --- |
| `brew.table()` | A tidy table of every stored recipe |
| `brew.go('brewday')` | Jump straight to a screen |
| `brew.resetToSamples()` | Wipe everything, restore the four samples |
| `brew.offline.status()` | Is offline support on, and what is saved |
| `brew.offline.refresh()` | Clear the saved copies and reload |

## Not built yet

Deliberately out of scope for version 1, with the doors left open for each:
phone upload over Wi-Fi, the two Tilt fermentation sensors, a brew logbook,
batch and water calculators, an "On Tap" board, BeerXML import, and Raspberry
Pi kiosk mode.

See `PLAN.md` for the full plan and `Brewstation_Brief.md` for the brief.
