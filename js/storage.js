/* ==========================================================================
   Working Dog Brewery — storage.js  ·  THE DATA LAYER
   --------------------------------------------------------------------------
   This is the ONLY file in the whole app allowed to touch localStorage.
   Everything else asks this file for data and never reaches past it.

   That rule is the whole point. The brief wants the storage separated from
   the screens so it can move to the Raspberry Pi later. When that day comes,
   the insides of this one file get rewritten to talk to the Pi instead, the
   function names below stay exactly as they are, and not one line of the
   screen code has to change.

   So: if you ever find yourself typing `localStorage` in another file, that
   is the signal a function is missing from here.
   --------------------------------------------------------------------------

   HOW THE BROWSER'S STORAGE WORKS

   localStorage is a small box the browser keeps for this one website. It
   survives closing the tab, quitting the browser and restarting the laptop.
   It has two quirks worth knowing:

   1. It can only hold TEXT. An object has to be turned into text on the way
      in (JSON.stringify) and back into an object on the way out
      (JSON.parse). Forgetting this is the single most common beginner bug
      with it, which is why it happens in exactly two places below.

   2. It can refuse. Private browsing, a full disk, or a locked-down browser
      can make it throw an error. So every read and write here is wrapped in
      try/catch, and the app carries on with recipes held in memory for the
      session rather than crashing on Joel mid-brew.
   ========================================================================== */

import { SAMPLE_RECIPES, makeId } from './model.js';


/** The one key everything is filed under. */
// Deliberately still the old name. This string is the address Joel's
// recipes are filed under in the browser, so renaming it along with the
// brewery would leave every recipe already saved sitting at an address
// nothing reads any more. A name on a screen is cosmetic; a storage key
// is not.
const STORAGE_KEY = 'joels-brew-barn';

/** Bumped only if the shape of the data ever changes. Written into every
 *  backup file so a future version can still read today's exports. */
const SCHEMA_VERSION = 1;

/* The text size a device starts at, in pixels on the <html> element.
   Every size in styles.css is in rem, so this one number scales the whole
   app. 19 ("Large") rather than 16 because the app is read from across a
   barn, not from a desk — tested from about ten feet away. Joel can still
   change it in Settings; this is only where he starts.

   Declared here, not in app.js, so there is exactly one copy of it. */
export const DEFAULT_TEXT_SIZE = 19;

/** What a brand-new install looks like before the samples go in. */
function emptyBox() {
  return {
    schemaVersion: SCHEMA_VERSION,
    recipes: [],
    brewDay: null,
    settings: { soundEnabled: false, textSize: DEFAULT_TEXT_SIZE },
  };
}

/* The whole data set, held in memory while the app runs. Reading from
   memory is instant; we only touch localStorage when something changes. */
let box = emptyBox();

/* Set to true if the browser refuses to store anything, so we can warn
   once rather than on every keystroke. */
let storageBroken = false;


/* ==========================================================================
   READING AND WRITING THE BOX
   ========================================================================== */

/**
 * Load everything from the browser, or start fresh.
 * Called once, automatically, at the bottom of this file.
 */
function load() {
  let text = null;

  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    storageBroken = true;
    console.warn('Storage cannot be read. Recipes will not survive a reload.', err);
  }

  // Nothing stored yet: this is a brand-new install. Plant the samples so
  // there is something to look at.
  if (!text) {
    box = emptyBox();
    box.recipes = structuredClone(SAMPLE_RECIPES);
    save();
    return;
  }

  try {
    const parsed = JSON.parse(text);

    // A sanity check. If what came back is not shaped like our box, better
    // to start clean than to crash on every screen.
    if (!parsed || !Array.isArray(parsed.recipes)) {
      throw new Error('Stored data is not shaped like a recipe box.');
    }

    box = {
      schemaVersion: parsed.schemaVersion ?? SCHEMA_VERSION,
      recipes:       parsed.recipes,
      brewDay:       parsed.brewDay  ?? null,
      settings:      { ...emptyBox().settings, ...(parsed.settings ?? {}) },
    };
  } catch (err) {
    console.warn('Stored data could not be read, starting fresh.', err);
    box = emptyBox();
    box.recipes = structuredClone(SAMPLE_RECIPES);
    save();
  }
}


/**
 * Write everything back to the browser.
 * Every change below calls this, so a crash or a closed lid never loses
 * more than the change in progress.
 */
function save() {
  if (storageBroken) return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(box));
  } catch (err) {
    storageBroken = true;
    console.warn('Could not save. Changes will be lost when the app closes.', err);
  }
}


/* ==========================================================================
   RECIPES
   --------------------------------------------------------------------------
   Note that everything handed out is a COPY (structuredClone), and
   everything taken in is copied before being stored.

   Without that, a screen holding a recipe would be holding the real stored
   object, and a stray edit on that screen would silently change what is in
   the box without anything being saved — so it would look right until the
   next reload, then vanish. Copying in and out makes that impossible.
   ========================================================================== */

/**
 * Every recipe, in the order they were added.
 *
 * Deliberately NOT sorted here. What order to show them in is a question
 * about a screen, and screens are not this file's business — the Recipe Box
 * sorts them A-Z in ui.js, and a future "recently brewed" list could sort
 * the same data differently without arguing with it.
 *
 * @returns {object[]}
 */
export function listRecipes() {
  return structuredClone(box.recipes);
}


/**
 * One recipe by its id.
 * @param {string} id
 * @returns {object|null}
 */
export function getRecipe(id) {
  const found = box.recipes.find((r) => r.id === id);
  return found ? structuredClone(found) : null;
}


/**
 * Add a new recipe.
 * @param {object} recipe
 * @returns {object} the stored recipe, with its id and timestamps filled in
 */
export function addRecipe(recipe) {
  const now = new Date().toISOString();

  const stored = {
    ...structuredClone(recipe),
    id:        recipe.id || makeId(),
    createdAt: recipe.createdAt || now,
    updatedAt: now,
  };

  box.recipes.push(stored);
  save();
  return structuredClone(stored);
}


/**
 * Change an existing recipe.
 * @param {string} id
 * @param {object} changes - only the fields to change
 * @returns {object|null} the updated recipe, or null if there is no such id
 */
export function updateRecipe(id, changes) {
  const index = box.recipes.findIndex((r) => r.id === id);
  if (index === -1) return null;

  box.recipes[index] = {
    ...box.recipes[index],
    ...structuredClone(changes),
    id,                                    // the id is never editable
    updatedAt: new Date().toISOString(),
  };

  save();
  return structuredClone(box.recipes[index]);
}


/**
 * Delete a recipe.
 * @param {string} id
 * @returns {boolean} true if one was actually removed
 */
export function deleteRecipe(id) {
  const before = box.recipes.length;
  box.recipes = box.recipes.filter((r) => r.id !== id);

  // If the deleted recipe was mid-brew, that brew day is meaningless now.
  if (box.brewDay && box.brewDay.recipeId === id) {
    box.brewDay = null;
  }

  save();
  return box.recipes.length < before;
}


/* ==========================================================================
   BREW DAY IN PROGRESS
   --------------------------------------------------------------------------
   Just enough to answer "where was he?" after the app closes. Step 8 writes
   to this on every Next and Back.
   ========================================================================== */

/** @returns {object|null} */
export function getBrewDay() {
  return box.brewDay ? structuredClone(box.brewDay) : null;
}

/** @param {object} state - { recipeId, stepIndex, startedAt, timer } */
export function setBrewDay(state) {
  box.brewDay = structuredClone(state);
  save();
}

export function clearBrewDay() {
  box.brewDay = null;
  save();
}


/* ==========================================================================
   SETTINGS
   ========================================================================== */

/** @returns {object} */
export function getSettings() {
  return structuredClone(box.settings);
}

/** @param {object} changes - only the settings to change */
export function updateSettings(changes) {
  box.settings = { ...box.settings, ...structuredClone(changes) };
  save();
  return structuredClone(box.settings);
}


/* ==========================================================================
   THE STARTER LIBRARY
   --------------------------------------------------------------------------
   324 ready-made recipes in data/recipe-library.json, to browse and copy
   from. They are NOT in the box above, and that is the whole design:

   - The box is Joel's, and lives in the browser's storage, which holds
     about 5 MB. The library is 2 MB. Pouring it in would spend nearly half
     his room on recipes he did not write, and the browser would start
     refusing to save the ones he did.
   - The library never changes, so it does not need saving. It is a file the
     app ships with. The service worker keeps a copy on the device, so it
     works in the barn with the Wi-Fi off, like everything else.
   - Read-only means no "did I edit the library or my own copy?" Copying one
     across makes it his, with its own id, and the original stays put.

   So this section holds the library in memory and hands out copies, and
   the writing functions above are untouched by it.
   ========================================================================== */

const LIBRARY_URL = './data/recipe-library.json';

/* The parsed file, once it has arrived. */
let library = null;

/* The in-flight request. Kept so that two screens asking at the same
   moment share one download instead of starting two. */
let libraryRequest = null;

/* Set if the file could not be fetched, so the screen can say so. */
let libraryError = null;


/**
 * Fetch the library, once.
 *
 * Deliberately NOT called when the app starts. It is 2 MB, and making every
 * launch wait for it would slow down the screen Joel actually opens — his
 * own recipes. The browse screen calls this the first time it is opened,
 * and every time after that it is already here.
 *
 * @returns {Promise<{ok: boolean, count: number, error: string|null}>}
 */
export function loadLibrary() {
  if (library) {
    return Promise.resolve({ ok: true, count: library.recipes.length, error: null });
  }
  if (libraryRequest) return libraryRequest;

  libraryRequest = (async () => {
    try {
      const response = await fetch(LIBRARY_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const doc = await response.json();
      if (!doc || !Array.isArray(doc.recipes)) {
        throw new Error('that file is not a recipe library');
      }

      library = doc;
      libraryError = null;
      return { ok: true, count: doc.recipes.length, error: null };
    } catch (err) {
      libraryError = err.message;

      // Let a later attempt try again — the first one may simply have been
      // made before the service worker had the file saved.
      libraryRequest = null;

      return { ok: false, count: 0, error: err.message };
    }
  })();

  return libraryRequest;
}


/** True once the library is in memory. */
export function isLibraryLoaded() {
  return library !== null;
}


/** Why the library could not be loaded, or null. */
export function getLibraryError() {
  return libraryError;
}


/**
 * Every library recipe. Copies, like everything else handed out here.
 * @returns {object[]}
 */
export function listLibrary() {
  return library ? structuredClone(library.recipes) : [];
}


/**
 * One library recipe by its id.
 * @param {string} id
 * @returns {object|null}
 */
export function getLibraryRecipe(id) {
  if (!library) return null;
  const found = library.recipes.find((r) => r.id === id);
  return found ? structuredClone(found) : null;
}


/** Where the library's recipes came from, for crediting them on screen. */
export function getLibrarySources() {
  return library ? structuredClone(library.sources ?? []) : [];
}


/**
 * Copy a library recipe into Joel's own box.
 *
 * What comes out is an ordinary recipe, indistinguishable from one he typed
 * himself: a fresh `r_...` id, and nothing left on it that the editor would
 * quietly drop the first time he changed something.
 *
 * The library's own extra fields are the reason this is not a plain
 * addRecipe(). The brewery's words — tagline, description, tip, twist, food
 * pairings — and the published numbers (ABV, IBU, gravities, first brewed)
 * are worth keeping, but they are not part of what a recipe IS, so the editor
 * does not know about them and would lose them on the first save. Folding
 * them into `notes` — which the editor does keep — means they survive.
 * `flavour`, `taste` and `source` are for browsing and searching the library,
 * and have no meaning once a recipe is his, so they go.
 *
 * @param {string} id - a library recipe id
 * @returns {object|null} the new recipe, or null if there is no such id
 */
export function copyLibraryRecipe(id) {
  const source = getLibraryRecipe(id);
  if (!source) return null;

  const numbers = [];
  if (source.abv) numbers.push(`${source.abv}% ABV`);
  if (source.ibu) numbers.push(`${source.ibu} IBU`);
  if (source.targetOG) numbers.push(`OG ${gravityAsText(source.targetOG)}`);
  if (source.targetFG) numbers.push(`FG ${gravityAsText(source.targetFG)}`);
  if (source.firstBrewed) numbers.push(`First brewed ${source.firstBrewed}`);

  const notes = [
    source.tagline,
    source.description,
    source.tips,
    source.twist,
    source.foodPairing?.length
      ? `Good with: ${source.foodPairing.join(', ')}.`
      : '',
    numbers.length ? `${numbers.join(' · ')}.` : '',
    source.notes,
  ].map((t) => (t || '').trim()).filter(Boolean).join('\n\n');

  const copy = { ...source, notes };

  // Library-only fields: see above.
  delete copy.description;
  delete copy.tips;
  delete copy.taste;
  delete copy.flavour;
  delete copy.source;
  delete copy.tagline;
  delete copy.twist;
  delete copy.abv;
  delete copy.ibu;
  delete copy.targetOG;
  delete copy.targetFG;
  delete copy.firstBrewed;
  delete copy.foodPairing;

  // A fresh id, so this is his copy and not a second claim on the
  // library's. addRecipe() fills in the timestamps.
  copy.id = makeId();
  delete copy.createdAt;
  delete copy.updatedAt;

  return addRecipe(copy);
}

/** 1052 -> "1.052", the way gravity is written on a recipe sheet. */
function gravityAsText(points) {
  const s = String(points);
  return s.length === 4 ? `1.${s.slice(1)}` : s;
}


/**
 * The names already in the box, lower-cased, as a Set.
 *
 * The browse screen uses this to mark what Joel has already taken, so he
 * does not add the same beer three times over several visits. Matching on
 * the name rather than tracking the library id is the choice that survives
 * editing: he can change everything about his copy and it is still the same
 * beer, and nothing has to be stored to remember the link.
 *
 * @returns {Set<string>}
 */
export function recipeNamesHeld() {
  return new Set(box.recipes.map((r) => (r.name || '').trim().toLowerCase()));
}


/* ==========================================================================
   BACKUP — export and import
   --------------------------------------------------------------------------
   Step 10 wires these to a download and a file picker. The functions are
   here now because they belong to the data layer, not to a screen.
   ========================================================================== */

/**
 * Everything, ready to be written to a backup file.
 * @returns {object}
 */
export function exportAll() {
  return structuredClone({
    schemaVersion: SCHEMA_VERSION,
    exportedAt:    new Date().toISOString(),
    recipes:       box.recipes,
    settings:      box.settings,
  });
}


/**
 * Read a backup back in.
 *
 * @param {object} data - the parsed contents of a backup file
 * @param {'merge'|'replace'} mode
 *        merge   - keep what is here and add what is missing (the safe one)
 *        replace - throw away what is here and use the file
 * @returns {{added: number, skipped: number, problems: string[]}}
 */
export function importAll(data, mode = 'merge') {
  const problems = [];

  if (!data || !Array.isArray(data.recipes)) {
    return { added: 0, skipped: 0, problems: ['That file is not a recipe backup.'] };
  }

  if (data.schemaVersion > SCHEMA_VERSION) {
    problems.push(
      `That backup was made by a newer version of the app (version ` +
      `${data.schemaVersion}; this one reads up to ${SCHEMA_VERSION}). ` +
      `Some things may be missing.`
    );
  }

  if (mode === 'replace') {
    box.recipes = [];
    box.brewDay = null;
  }

  let added   = 0;
  let skipped = 0;

  for (const incoming of data.recipes) {
    const clash = box.recipes.find((r) => r.id === incoming.id);

    if (clash) {
      // Same id already here. Keep whichever was edited more recently,
      // so importing an old backup cannot quietly undo newer work.
      if ((incoming.updatedAt ?? '') > (clash.updatedAt ?? '')) {
        Object.assign(clash, structuredClone(incoming));
        added++;
      } else {
        skipped++;
      }
    } else {
      box.recipes.push(structuredClone(incoming));
      added++;
    }
  }

  save();
  return { added, skipped, problems };
}


/* ==========================================================================
   HOUSEKEEPING
   ========================================================================== */

/**
 * Wipe everything and put the four samples back.
 * Handy while building; also the honest way to test a fresh install.
 */
export function resetToSamples() {
  box = emptyBox();
  box.recipes = structuredClone(SAMPLE_RECIPES);
  save();
  return listRecipes();
}


/** True if the browser refused to store anything this session. */
export function isStorageBroken() {
  return storageBroken;
}


/* Load as soon as this file is imported, so every other file can assume
   the data is already there. */
load();
