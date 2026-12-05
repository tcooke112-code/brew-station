# Brew Station — Version 1 Plan

Written Nov 27, 2026. Covers **Version 1 only** (the app). Later phases stay possible but
are not built.

> **Renamed Nov 30, 2026.** The app was built as "Joel's Brew Barn" and is now
> **Working Dog Brewery**, mascot a Saint Bernard, after input from Joel's kids. The
> green-and-yellow livery stays, now read as the colours of working equipment — a working
> dog and a working tractor — rather than as a John Deere costume.
>
> Two identifiers deliberately keep the old name, and should not be tidied up:
> `STORAGE_KEY` in `js/storage.js` (it is the address recipes are filed under on a device;
> renaming it orphans every recipe already saved) and the `brew-barn-backup-*.json` export
> filename in `js/backup.js` (`.gitignore` matches `brew-barn-*.json` to keep Joel's
> recipes out of the public repo, so renaming the export steps out from behind that guard).
>
> Where the old name appears below it is left as the historical record of what was built
> and tested at the time. `Brewstation_Brief.md` is untouched for the same reason: it is
> the family's original brief, including their own suggestion of a wood-burned
> "Joel's Brew Barn" nameplate for the physical build.

---

## Decisions already made

| Decision | Choice |
| --- | --- |
| Build approach | Plain HTML, CSS and JavaScript. No build step, no npm packages. |
| Starter recipes | 3–4 hand-written sample recipes (one extract, one all-grain, mixed styles). |
| Brew-day steps | Generated automatically from the recipe's type and numbers. Editable later. |
| Hosting | GitHub + GitHub Pages, folded in early since Timothy has an account. |
| Name | **Working Dog Brewery** (Nov 30, 2026). Was "Joel's Brew Barn". |
| Default batch size | 5 gallons, pre-filled in the editor and changeable per recipe. |
| Styles | Eight: IPA, Lager, Ale, Stout, Porter, Wheat, Sour, Other. |
| Reading distance | 2–3 feet at the ledge. Sets the base type sizes. |
| Importing his old recipes | Unknown whether he uses brewing software. Step 10 has a fork for it. |

### Words explained once

- **PWA (progressive web app)** — a website that behaves like an installed app: it gets a
  home-screen icon and keeps working with no internet.
- **Service worker** — a small background script a PWA uses to save its own files on the
  device. This is what makes the app work offline.
- **Local server** — a program on your laptop that serves your files at a web address like
  `http://localhost:8000`. Browsers refuse to run service workers and modules from a
  plain file, so we need one. It's one terminal command.
- **localStorage** — a small box of storage the browser keeps per website. Our recipes
  live here. It survives closing the browser and restarting the laptop.
- **JSON** — a plain-text way of writing structured data. Human-readable, so a backup
  file can be opened in any text editor.
- **Module** — one JavaScript file with one job, that other files can borrow from. This is
  how we keep storage separate from the screens, as the brief requires.
- **Repo (repository)** — a project folder that git tracks the history of.
- **Wake lock** — a browser feature that asks the device not to sleep the screen.

---

## File layout

```
Brewstation Project/
  index.html              the one page; screens are shown and hidden inside it
  styles.css              the deep green + yellow theme, and the big type
  manifest.webmanifest    the app's name and icon, for "Add to Home Screen"
  service-worker.js       saves the app's files on the device so it works offline
  js/
    storage.js            THE DATA LAYER — the only file that touches localStorage
    model.js              what a recipe is; validation; the sample recipes
    steps.js              turns a recipe into a brew-day step list
    timer.js              clock-based countdowns and the alarm
    ui.js                 draws each screen
    app.js                wires it together and handles navigation
  assets/
    alarm.wav             the timer alarm
    icon-192.png          home-screen icons
    icon-512.png
  PLAN.md                 this file
  Brewstation_Brief.md    the brief
```

**Why `storage.js` is alone:** the brief asks to keep storage separate from the screens so
it can move to the Raspberry Pi later. Every other file asks `storage.js` for data and
never reaches into the browser's storage itself. When the Pi arrives, we rewrite that one
file to talk to the Pi instead, and nothing else changes.

**Joel's privacy:** his recipes live in the browser's storage on his device, never in the
repo. Only the sample recipes are in the public code.

---

## The five screens

### 1. Recipe Box — the home screen

A scrolling grid of recipe cards. Each card shows the name in large yellow type, the style,
a badge reading **EXTRACT** or **ALL-GRAIN**, and the batch size.

Across the top: big filter buttons — **All · IPA · Lager · Ale · Stout · Porter · Wheat ·
Sour · Other** — and a search box that matches recipe names.

Nine buttons won't fit one row on a 10-inch screen, so they wrap onto two rows and we let
them. Two rows of buttons big enough to hit with a wet hand beats one row of small ones. Bottom right: a large yellow **+ New Recipe**
button. Top right: a small gear for Settings.

Tapping a card opens Recipe Detail.

### 2. Recipe Detail — read before you brew

Everything about one recipe, read-only:

- Name, style, type, batch size
- **Ingredients** as a table: amount, unit, name, and when it goes in
- **Mash** temperature and length (all-grain only)
- **Boil** length
- **Fermentation plan**: each stage with its days and temperature
- **Notes**
- A preview of the brew-day steps this recipe will produce

Three buttons: a big yellow **START BREW DAY**, plus **Edit** and **Delete** (delete asks
first). A **Back** button returns to the Recipe Box.

### 3. Recipe Editor — add or change a recipe

One form, used for both new and existing recipes.

- **Name** — free text
- **Style** — dropdown: IPA, Lager, Ale, Stout, Porter, Wheat, Sour, Other
- **Type** — two big buttons: Extract or All-grain. This choice decides the steps.
- **Batch size** — in US gallons, pre-filled with 5
- **Mash** — temperature in °F and minutes (only shown for all-grain)
- **Boil length** — minutes
- **Ingredients** — a list of rows you add and remove. Each row: amount, unit
  (lb, oz, tsp, pkg, each), name, kind (grain, extract, hop, yeast, other), and
  **"at minute"** for things added during the boil.
- **Fermentation plan** — rows of stage, days and °F. Primary is required.
- **Notes** — free text

**Save** writes it to storage and returns to the recipe. **Cancel** discards.

> **"At minute" explained.** Brewers say "a 60-minute hop addition" meaning it goes in
> with 60 minutes of boil remaining — so at the *start* of a 60-minute boil. A 5-minute
> addition goes in near the end. The app uses these numbers to fire the hop alarms during
> the boil, so getting them right matters.

### 4. Brew Day — one step per screen

The screen Joel actually uses, with his hands wet.

Top bar: recipe name, **Step 4 of 17**, and a small **Exit** that saves his place.

Middle: the step title in very large yellow type, a line or two of detail underneath, and
when the step has one, a **target temperature** in a box of its own.

When a step has a timer, a timer panel appears: the countdown in huge digits, and
**START / PAUSE / RESET**. During the boil step, the panel also lists the upcoming hop
additions, and when one comes due the alarm sounds and a yellow banner reads
**ADD 1 oz CENTENNIAL — NOW**. Joel taps to acknowledge it.

Bottom: a very large yellow **NEXT** across most of the width, and a smaller dark **BACK**.

The last step is a **Brew day complete** screen.

**Resuming.** Every Next, Back and timer tick saves his place. If the app closes — tab shut,
battery dead, iPad asleep — reopening it offers **Resume brew day: Barn Burner IPA, step 6**.
Timers are worked out from the clock, not by counting ticks, so a 60-minute boil started at
2:00 still ends at 3:00 even if the app was closed for ten minutes in between.

**Why the boil is one step, not many.** The boil runs on one clock for 60 minutes while
several things go in at different moments. If each hop were its own Next-able step, pressing
Next would fight the clock. So the boil is a single step that owns the boil countdown, and
the additions are alarms within it.

### 5. Settings and Backup

Short screen, four things:

- **Enable sound** — a button that plays the alarm once. Browsers and iPads refuse to play
  sound until the user taps something, so this tap is what unlocks the alarms, and it also
  lets Joel check his volume isn't muted.
- **Export all recipes** — downloads a `.json` backup file.
- **Import recipes** — pick a backup file; asks whether to merge or replace.
- **Text size** — Normal / Large / Extra large, for arm's-length reading.

**Type sizes**, built for standing 2–3 feet from a 10-inch screen: body text 20px, recipe
card names 28px, brew-day step titles 44px, the timer countdown 80px, and the NEXT button's
label 32px. The text-size setting scales all of them together, so Large and Extra large are
insurance if the real ledge turns out further away than expected.

---

## The recipe data format

In plain language: a recipe is a **name**, a **style**, whether it's **extract or
all-grain**, how many **gallons**, a list of **ingredients** (each with an amount, a unit,
and optionally when it goes into the boil), the **mash** and **boil** lengths, a
**fermentation plan**, and **notes**.

As JSON:

```json
{
  "id": "r_8f3a2c",
  "name": "Barn Burner IPA",
  "style": "ipa",
  "method": "all-grain",
  "batchGallons": 5,
  "mash": { "tempF": 152, "minutes": 60 },
  "boilMinutes": 60,
  "ingredients": [
    { "kind": "grain", "amount": 10,  "unit": "lb",  "name": "2-Row Pale Malt",  "atMinute": null },
    { "kind": "grain", "amount": 1,   "unit": "lb",  "name": "Crystal 40L",      "atMinute": null },
    { "kind": "hop",   "amount": 1,   "unit": "oz",  "name": "Centennial",       "atMinute": 60 },
    { "kind": "other", "amount": 1,   "unit": "tsp", "name": "Irish Moss",       "atMinute": 15 },
    { "kind": "hop",   "amount": 2,   "unit": "oz",  "name": "Citra",            "atMinute": 5 },
    { "kind": "yeast", "amount": 1,   "unit": "pkg", "name": "Safale US-05",     "atMinute": null }
  ],
  "fermentation": [
    { "stage": "primary",   "days": 14, "tempF": 68 },
    { "stage": "secondary", "days": 7,  "tempF": 68 }
  ],
  "notes": "Joel's house IPA. Dry hop after day 7.",
  "customSteps": null,
  "createdAt": "2026-11-27T22:40:00Z",
  "updatedAt": "2026-11-27T22:40:00Z"
}
```

Field notes:

- `id` — a short code the app invents, so two recipes can share a name.
- `style` — one of `ipa`, `lager`, `ale`, `stout`, `porter`, `wheat`, `sour`, `other`. Lower
  case in the data, pretty capitals on screen. The filter buttons use this. Keeping the list
  in one place in `model.js` means adding a ninth style later is a one-line change.
- `method` — `extract` or `all-grain`. This decides the step list.
- `mash` — all-grain only; `null` for extract recipes.
- `atMinute` — minutes of boil remaining when it goes in. `null` means not a boil addition.
- `customSteps` — `null` in Version 1, which means "generate the steps". Reserved so Joel
  can hand-edit a step list later without changing the format.
- `createdAt` / `updatedAt` — timestamps, so a future logbook has something to sort by.

### What the whole storage box looks like

This same shape is also the export/backup file, so a backup is just a copy of everything:

```json
{
  "schemaVersion": 1,
  "recipes": [ /* recipe objects as above */ ],
  "brewDay": {
    "recipeId": "r_8f3a2c",
    "stepIndex": 6,
    "startedAt": "2026-11-27T14:02:00Z",
    "timer": { "endsAt": "2026-11-27T15:02:00Z", "paused": false, "acknowledged": [60, 15] }
  },
  "settings": { "soundEnabled": true, "textSize": "large" }
}
```

`schemaVersion` lets a future version read today's backups. `brewDay` is `null` when no
brew day is in progress. Timers store **when they end**, not how much is left — that's what
keeps them accurate across interruptions.

---

## Brew-day steps: how the two types differ

Both lists are generated from the recipe's own numbers. Ingredient names and amounts are
written into the step text, so Joel never has to flip back to the recipe.

**All-grain** (about 15–17 steps)

1. Gather equipment and sanitize
2. Heat strike water to *(mash temp + 10)* °F
3. Mash in — add the grain, stir
4. Mash rest — **timer** *mash.minutes*, target *mash.tempF* °F
5. Heat sparge water to 170 °F
6. Sparge and collect the wort
7. Bring to a boil
8. **Boil** — **timer** *boilMinutes*, with an alarm for each boil addition
9. Flameout — last additions if any
10. Chill to *primary* °F
11. Transfer to the fermenter
12. Top up to *batchGallons* gallons if short
13. Pitch the yeast
14. Seal, and set the fermenter to *primary.tempF* °F
15. Clean up
16. Fermentation plan reminder — each stage, days and °F
17. Brew day complete

**Extract** (about 13–15 steps) — no mash or sparge; instead:

1. Gather equipment and sanitize
2. Heat *(about half the batch)* gallons of water to 155 °F
3. Steep the specialty grains — **timer** 20 min *(only if the recipe has grains)*
4. Remove the grains, take the pot off the heat
5. Stir in the malt extract until fully dissolved
6. Return to the heat and bring to a boil
7. **Boil** — **timer** *boilMinutes*, with an alarm for each boil addition
8. …then identical to all-grain from flameout onwards.

---

## The work, in small steps

Each step ends with a test you run in your browser. Nothing moves on until its test passes.

| # | Step | Your test in the browser |
| --- | --- | --- |
| 0 | **Setup** — folder, git, local server, a blank page | `http://localhost:8000` shows the app name (then "Joel's Brew Barn") |
| 1 | **Theme and shell** — green/yellow, big type, five empty screens, navigation | Click between all five screens; read the text from arm's length |
| 2 | **Data layer** — `storage.js` plus the sample recipes | Browser console: `brew.listRecipes()` lists 4 recipes; reload, still 4 |
| 3 | **Recipe Box** — cards, style filters, search | Tap **IPA**: only IPAs show. Type "stout": the stout shows |
| 4 | **Recipe Detail** — the read-only view | Open each sample; every number matches the recipe |
| 5 | **Editor: add** | Add a recipe, see it in the box, reload, it's still there |
| 6 | **Editor: edit and delete** | Rename one and see it change; delete one and see it gone after reload |
| 7 | **Step generator** | An extract and an all-grain recipe show different, correct step lists |
| 8 | **Brew Day mode** — one step per screen, Next/Back, resume | Walk to step 6, close the tab, reopen: it offers to resume at step 6 |
| 9 | **Timers, alarm and hop flags** | A 1-minute timer sounds the alarm. Close the lid for 2 minutes: the countdown is correct on waking |
| 10 | **Export and import** | Export, delete a recipe, import the file, it's back |
| 10b | **BeerXML import** — only if Joel turns out to use brewing software | Import his real export file; his recipes appear in the box |
| 11 | **Offline** — manifest and service worker | Turn off Wi-Fi, reload: the app still opens and works |
| 12 | **Publish** — GitHub repo and GitHub Pages | Open the Pages link on the iPad, Add to Home Screen, run a brew day; the screen doesn't sleep |
| 13 | **Full pretend brew day** — the Version 1 acceptance test | Add a recipe from scratch and run it end to end without help, Wi-Fi off |

Steps 0–2 are one sitting. Each of 3–11 is a short sitting on its own. Step 12 is the first
time the iPad is involved. Step 13 is the brief's own test for Phase 1.

**Step 10b is a fork, not a commitment.** If Joel uses BeerSmith, Brewfather or similar, it
can export BeerXML, and reading that file would carry his whole recipe collection across
without re-typing a word — easily the biggest time-saver in the project. If he's on paper
and memory as the brief assumes, we skip 10b entirely. Either way the recipe format above
doesn't change; a BeerXML reader is a separate file that produces recipes in our shape.
This is worth finding out before step 10, not before step 0.

### Which acceptance criterion each step satisfies

| Brief's criterion | Done after step |
| --- | --- |
| Recipe box — add, edit, delete, survives closing | 6 |
| Two recipe types show the correct steps | 7 |
| Offline library with style filters | 3 and 11 |
| Brew day mode, one step per screen, resumes | 8 |
| Timers with alarm and hop flags, accurate after interruptions | 9 |
| Backup — export and import | 10 |
| Look — readable at arm's length, deep green and yellow | 1, confirmed on the iPad at 12 |

---

## Terminal instructions

You only need the terminal for three things: the one-time setup, starting the local server,
and saving your work to git.

### One-time setup (step 0)

Tell git who you are. Use the name and email on your GitHub account:

```bash
git config --global user.name "Timothy J Cooke"
```

```bash
git config --global user.email "you@example.com"
```

Then, in the project folder, start tracking it:

```bash
cd "/Users/timothycooke/Claude/Brewstation Project" && git init -b main
```

### Starting the local server (every time you work)

```bash
cd "/Users/timothycooke/Claude/Brewstation Project" && python3 serve.py
```

Leave that running and open **http://localhost:8000** in your browser. To stop the server,
press `Control` and `C` in that terminal window.

When you change a file, just reload the browser.

> **Why `serve.py` and not `python3 -m http.server`?** The built-in server never tells the
> browser how long it may keep a file, and with no instruction browsers guess generously.
> You then edit a `.js` file, reload, and see your OLD code with no hint anything is wrong.
> This bit us for real in step 7. `serve.py` is the same server with one header added —
> "do not keep this" — so a plain reload always shows what is on disk. It is a development
> tool only; the published app wants the opposite, which is the service worker's job in
> step 11.
>
> If you ever suspect you are looking at stale code anyway, a hard reload
> (`Cmd`+`Shift`+`R`) forces the browser to re-fetch everything.

### After changing any file, once the service worker exists (step 11)

The service worker keeps saved copies of the app's files so it works with no
internet. That is exactly right in the barn and exactly wrong while you are editing
those files, so two things matter:

**Check the cache list still matches the app** — run this after adding any new file:

```bash
cd "/Users/timothycooke/Claude/Brewstation Project" && python3 check-offline.py
```

**Bump the version when you change a file.** In `service-worker.js`, change
`CACHE_NAME` from `brew-barn-v1` to `v2`, and so on. Browsers decide whether to install
a new service worker by comparing the file byte for byte; if it has not changed, they
keep the old one, and the old one keeps serving the old copies of everything.

**If an edit still does not show up**, open the browser console and run:

```text
brew.offline.refresh()
```

That throws away every saved copy and reloads with the real files.

### Saving your work (end of each step)

```bash
cd "/Users/timothycooke/Claude/Brewstation Project" && git add -A && git commit -m "Step 3: recipe box with style filters"
```

### Publishing (step 12)

Create an empty repo named `brew-station` on github.com — no README, no .gitignore — then:

```bash
cd "/Users/timothycooke/Claude/Brewstation Project" && git remote add origin https://github.com/YOUR-USERNAME/brew-station.git && git push -u origin main
```

Then in the repo on github.com: **Settings → Pages → Source: Deploy from a branch →
Branch: main, folder: / (root) → Save**. A minute later the app is live at
`https://YOUR-USERNAME.github.io/brew-station/`, which is the address to open on the iPad.

---

## Deliberately not built in Version 1

Kept possible, but no work spent on them: phone upload and QR codes, the Tilt sensors and
fermentation dashboard, the brew logbook, the calculators, the "On Tap" board, the BrewDog
library import, and Raspberry Pi kiosk mode. BeerXML import is the one maybe — see step 10b.

Three places where Version 1 leaves a door open on purpose:

- `storage.js` is the only file that touches storage, so moving to the Pi means rewriting
  one file.
- `customSteps` already exists in the recipe format, so hand-edited step lists need no
  format change.
- `schemaVersion` is in every backup, so later versions can still read today's files.

---

## Still open

Settled on Nov 27: batch size 5 gallons, eight styles, 2–3 feet reading distance.

Two left. Neither blocks starting, and each has a deadline well after step 0.

1. **Does Joel use brewing software?** — needed before **step 10**. Ask whoever can ask him
   without spoiling the surprise. A yes means step 10b and his whole collection imported; a
   no means we skip it. This is the same person the brief needs for collecting his unwritten
   recipes, so it's one conversation, not two.
2. **Which iPad to test on** — needed before **step 12**. Testing on the household iPad is
   how the surprise gets out. A borrowed one, or a friend's, is safer. Steps 0–11 are all
   laptop work, so there's time.
