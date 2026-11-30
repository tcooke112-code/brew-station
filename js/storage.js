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
