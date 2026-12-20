/* ==========================================================================
   Working Dog Brewery — library.js
   --------------------------------------------------------------------------
   The library: 324 ready-made recipes — the whole DIY Dog collection — to
   browse, search and copy from. Shipped as data/recipe-library.json; see
   data/README.md for where they came from.

   This file draws two screens and searches the library. It reads through
   storage.js like every other screen file and never touches the browser's
   storage itself. The library is read-only — the only thing that writes
   anything is "Add to my recipes", which asks storage.js to make Joel a
   copy of his own.

   WHY THE SEARCH IS A PLAIN SCAN

   No search index, and no search library. At 324 recipes a scan over 324
   short strings takes well under a millisecond, which is faster than a
   finger leaves the screen — on a Raspberry Pi as much as on a laptop. An
   index would be more code, and one more thing to keep in step with the
   data. If the library ever grew past about 20,000 recipes that trade would
   flip; it is nowhere near.
   ========================================================================== */

import * as storage from './storage.js';
import { STYLES, fuzzySuggestions } from './model.js';
import { el, styleLabel, methodLabel, panel, recipeDetailParts, didYouMeanRow } from './ui.js';


/* --------------------------------------------------------------------------
   View state. Which filter is pressed and what is typed are passing things,
   so they live here and never reach storage.js.
   -------------------------------------------------------------------------- */

let query       = '';
let activeStyle = 'all';
let selectedId  = null;

/* How many results are on screen. Even at 324 recipes Joel's iPad should not
   be asked to build every card to show him the first ten, so they arrive a
   screenful at a time. */
const PAGE  = 60;
let   shown = PAGE;

/* Each recipe's searchable text, built once when the library loads rather
   than on every keystroke. */
let blobs = new Map();


/* ==========================================================================
   SEARCHING
   --------------------------------------------------------------------------
   Four small functions. Every decision in them was made to fix a real wrong
   answer, which is why each one says what it fixed.
   ========================================================================== */

/**
 * Everything about one recipe worth searching, as one lowercase blob.
 *
 * The flavour tags are the reason "something peachy" works at all: they are
 * derived from the recipe's own hops, yeast and malts. The brewery's own
 * words — tagline, description, tip, twist and food pairings — are in here
 * too, so "tiramisu" finds the beer named after it and "vanilla" finds the
 * one vanilla beans went into.
 *
 * @param {object} recipe
 * @returns {string}
 */
function searchableText(recipe) {
  return [
    recipe.name,
    styleLabel(recipe.style),
    methodLabel(recipe.method),
    recipe.tagline || '',
    recipe.taste || '',
    recipe.description || '',
    recipe.tips || '',
    recipe.twist || '',
    (recipe.foodPairing || []).join(' '),
    (recipe.flavour || []).join(' '),
    recipe.ingredients.map((i) => i.name).join(' '),
  ].join(' \u0001 ').toLowerCase();
}


/**
 * The stems one typed word may match.
 *
 * "peachy" should find "peach" and "smoky" should find "smoke", without
 * dragging in a stemming library. Taking letters off the end does that, but
 * only within two limits, and both are load-bearing:
 *
 *   - at most two letters, or "blackcurrant" erodes to "blac" and matches
 *     every black malt in the library;
 *   - never below four, or "smoky" erodes to "smo" and matches "smooth".
 */
function stems(word) {
  const out = [word];
  for (let cut = word.length - 1; cut >= Math.max(4, word.length - 2); cut--) {
    out.push(word.slice(0, cut));
  }
  return out;
}


/**
 * Turn what Joel typed into one regular expression per word.
 *
 * Built once per search, not once per recipe. Each one is anchored to the
 * start of a word (\b), which matters more than it looks: a plain substring
 * search for "piney" also finds "Alpine", and hands him a page of beers
 * with nothing piney about them.
 *
 * @param {string} text
 * @returns {RegExp[]}
 */
function queryMatcher(text) {
  return text.toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => new RegExp('\\b(?:' + stems(word).join('|') + ')'));
}


/**
 * Every word has to match somewhere, so "coffee stout" means stouts with
 * coffee in them rather than everything coffee-ish plus every stout.
 */
function matches(blob, regexes) {
  return regexes.every((re) => re.test(blob));
}


/**
 * How well a recipe answers the search, so the best land first.
 *
 * The name counts for most — someone typing "porter" probably wants one
 * called that. Then how high the flavour sits in the recipe's own list,
 * which is already ordered by how strongly the ingredients contribute: a
 * beer dry-hopped with Citra is peachier than one with a handful of Citra
 * boiled for an hour, and the tag order knows that.
 */
function score(recipe, regexes) {
  const name = recipe.name.toLowerCase();
  const tag  = (recipe.tagline || '').toLowerCase();
  const desc = (recipe.description || '').toLowerCase();
  const flav = recipe.flavour || [];
  let total = 0;

  for (const re of regexes) {
    if (re.test(name)) total += 10;

    const at = flav.findIndex((tagname) => re.test(tagname));
    if (at >= 0) total += 8 - Math.min(at, 6);

    if (re.test(tag))  total += 4;
    if (re.test(desc)) total += 3;
  }
  return total;
}


/* ==========================================================================
   WHAT TO SHOW
   ========================================================================== */

/**
 * The library recipes passing the current filter and search, best first.
 * @returns {object[]}
 */
function visibleRecipes() {
  const all = storage.listLibrary()
    .filter((r) => activeStyle === 'all' || r.style === activeStyle);

  const typed = query.trim();
  if (!typed) {
    // Nothing typed: A–Z, so browsing has a predictable order.
    return all.sort((a, b) => a.name.localeCompare(b.name));
  }

  const regexes = queryMatcher(typed);
  if (!regexes.length) return all.sort((a, b) => a.name.localeCompare(b.name));

  return all
    .filter((r) => matches(blobs.get(r.id) ?? '', regexes))
    .map((r) => ({ r, s: score(r, regexes) }))
    // Best score first, then A–Z so equal scores are not in a random order.
    .sort((a, b) => b.s - a.s || a.r.name.localeCompare(b.r.name))
    .map((hit) => hit.r);
}


/* ==========================================================================
   THE BROWSE SCREEN
   ========================================================================== */

/** The style filter buttons, built from STYLES like the Recipe Box's. */
function renderFilters() {
  const holder = document.getElementById('lib-filters');
  if (!holder) return;
  holder.replaceChildren();

  for (const option of [{ id: 'all', label: 'All' }, ...STYLES]) {
    const button = el('button', 'chip', option.label);
    // Not `data-filter`: that is the Recipe Box's, and one stray listener
    // catching both would filter the wrong screen.
    button.dataset.libFilter = option.id;
    button.type = 'button';
    if (option.id === activeStyle) button.classList.add('is-on');
    holder.append(button);
  }
}


/** One library recipe card. */
function libraryCard(recipe, held) {
  const card = el('button', 'card');
  card.type = 'button';
  card.dataset.go = 'libitem';
  card.dataset.libId = recipe.id;

  card.append(el('span', 'card__name', recipe.name));

  const meta  = el('span', 'card__meta');
  const badge = el('span', 'badge', methodLabel(recipe.method).toUpperCase());
  if (recipe.method === 'extract') badge.classList.add('badge--alt');
  meta.append(
    badge,
    el('span', undefined,
       `${styleLabel(recipe.style)} · ${recipe.batchGallons} gal`)
  );

  // Marked rather than hidden: he may well want a second go at a beer he
  // has already copied, and hiding it would just look like a missing recipe.
  if (held) meta.append(el('span', 'card__held', 'In your recipes'));

  card.append(meta);

  // The line that makes scrolling the library worth doing: the brewery's
  // own one-liner where there is one, the generated line otherwise.
  const line = recipe.tagline || recipe.taste;
  if (line) card.append(el('span', 'card__taste', line));

  if (recipe.flavour?.length) {
    const tags = el('span', 'card__tags');
    for (const tag of recipe.flavour.slice(0, 5)) {
      tags.append(el('span', 'tag', tag));
    }
    card.append(tags);
  }

  return card;
}


/** Draw the browse screen from the library and the current filter. */
export function renderLibrary() {
  const holder = document.getElementById('lib-cards');
  const count  = document.getElementById('lib-count');
  if (!holder) return;

  holder.replaceChildren();

  // Still arriving, or it never did.
  if (!storage.isLibraryLoaded()) {
    const error = storage.getLibraryError();
    holder.append(error
      ? libraryProblem(error)
      : el('p', 'placeholder-note', 'Fetching the recipe library...'));
    if (count) count.textContent = '';
    return;
  }

  const total   = storage.listLibrary().length;
  const results = visibleRecipes();
  const held    = storage.recipeNamesHeld();

  if (count) {
    count.textContent = results.length === total
      ? `${total} recipes`
      : `${results.length} of ${total}`;
  }

  if (results.length === 0) {
    holder.append(nothingFound());
    return;
  }

  for (const recipe of results.slice(0, shown)) {
    holder.append(libraryCard(recipe, held.has(recipe.name.trim().toLowerCase())));
  }

  const left = results.length - shown;
  if (left > 0) {
    const more = el('button', 'btn btn--quiet',
      `Show ${Math.min(left, PAGE)} more (${left} to go)`);
    more.type = 'button';
    more.id = 'lib-more';
    holder.append(more);
  }
}


/** When the filter and search between them match nothing. */
function nothingFound() {
  const holder = el('div', 'empty');
  const typed  = query.trim();

  holder.append(el('p', 'empty__head', typed
    ? `Nothing in the library matches "${typed}".`
    : `No ${styleLabel(activeStyle)} recipes in the library.`));

  if (typed) {
    holder.append(el('p', 'empty__note',
      'Try a flavour — peachy, coffee, smoky, banana — or a hop or malt '
      + 'by name.'));

    // A near miss is still a miss worth rescuing: a name, style or
    // ingredient word within typo range gets offered, one tap away.
    const suggestions = fuzzySuggestions(typed, storage.listLibrary(), 2);
    if (suggestions.length) {
      holder.append(didYouMeanRow(suggestions, (recipe) => {
        const box = document.getElementById('lib-search');
        if (box) box.value = recipe.name;
        setLibrarySearch(recipe.name);
      }));
    }
  }

  const clear = el('button', 'btn btn--quiet', 'Show the whole library');
  clear.type = 'button';
  clear.id = 'lib-clear';
  holder.append(clear);
  return holder;
}


/** When the library file could not be fetched. */
function libraryProblem(message) {
  const holder = el('div', 'empty');
  holder.append(
    el('p', 'empty__head', 'The recipe library could not be opened.'),
    el('p', 'empty__note',
       `${message}. Your own recipes are unaffected. If this is the first `
       + `time the app has run on this device, it may not have saved the `
       + `library for offline use yet — try again with the Wi-Fi on.`)
  );

  const retry = el('button', 'btn btn--quiet', 'Try again');
  retry.type = 'button';
  retry.id = 'lib-retry';
  holder.append(retry);
  return holder;
}


/* ==========================================================================
   OPENING THE SCREEN
   ========================================================================== */

/**
 * Called every time the browse screen is opened. The first time, this is
 * what fetches the library; after that it is already in memory and this
 * just redraws.
 */
export async function openLibrary() {
  if (storage.isLibraryLoaded()) {
    renderFilters();
    renderLibrary();
    return;
  }

  renderFilters();
  renderLibrary();                       // shows "Fetching..."

  const result = await storage.loadLibrary();
  if (result.ok) buildSearchIndex();
  renderLibrary();
}


/** Each recipe's searchable text, built once. */
function buildSearchIndex() {
  blobs = new Map();
  for (const recipe of storage.listLibrary()) {
    blobs.set(recipe.id, searchableText(recipe));
  }
}


/* ==========================================================================
   CHANGING WHAT IS SHOWN
   ========================================================================== */

export function setLibrarySearch(text) {
  query = text;
  shown = PAGE;                  // a new search starts at the top
  renderLibrary();
}

export function setLibraryStyle(styleId) {
  activeStyle = styleId;
  shown = PAGE;

  for (const chip of document.querySelectorAll('#lib-filters .chip')) {
    chip.classList.toggle('is-on', chip.dataset.libFilter === styleId);
  }
  renderLibrary();
}

export function clearLibraryFilters() {
  query = '';
  const box = document.getElementById('lib-search');
  if (box) box.value = '';
  setLibraryStyle('all');
}

export function showMore() {
  shown += PAGE;
  renderLibrary();
}


/* ==========================================================================
   ONE LIBRARY RECIPE
   ========================================================================== */

export function setSelectedLibraryRecipe(id) {
  selectedId = id;
  renderLibraryItem();
}

export function getSelectedLibraryRecipe() {
  return selectedId ? storage.getLibraryRecipe(selectedId) : null;
}


/**
 * The reading panel: what the brewer says about it, and what we can work
 * out from the recipe itself.
 *
 * Every library recipe is a DIY Dog recipe, so the brewery's own words —
 * tagline, description, tip, twist and food pairings — are all here, and
 * labelled as theirs. The `taste` line and the flavour tags are ours,
 * derived from the ingredients, and are labelled that way too.
 */
function tastePanel(recipe) {
  const parts = [];

  if (recipe.tagline) {
    parts.push(el('p', 'panel__note', recipe.tagline));
  }

  if (recipe.description) {
    parts.push(el('p', 'panel__note', recipe.description));
    if (recipe.tips) {
      parts.push(el('p', 'panel__label', "The brewery's tip"));
      parts.push(el('p', 'panel__note', recipe.tips));
    }
    if (recipe.twist) {
      parts.push(el('p', 'panel__label', "The brewery's twist"));
      parts.push(el('p', 'panel__note', recipe.twist));
    }
    if (recipe.foodPairing?.length) {
      parts.push(el('p', 'panel__label', 'Good with'));
      parts.push(el('p', 'panel__note', recipe.foodPairing.join(', ') + '.'));
    }
    parts.push(el('p', 'panel__label', 'Worked out from the ingredients'));
  }

  if (recipe.taste) parts.push(el('p', 'panel__note', recipe.taste));

  if (recipe.flavour?.length) {
    const tags = el('div', 'card__tags');
    for (const tag of recipe.flavour) tags.append(el('span', 'tag', tag));
    parts.push(tags);
  }

  if (!parts.length) return null;
  return panel(recipe.description ? 'What the brewer says' : 'How it should taste',
               ...parts);
}


/**
 * The published numbers: ABV, IBU, gravities and the first-brewed date.
 * Library recipes only — his own recipes do not carry these.
 */
function statsPanel(recipe) {
  const bits = [];
  if (recipe.abv) bits.push(`${recipe.abv}% ABV`);
  if (recipe.ibu) bits.push(`${recipe.ibu} IBU`);
  if (recipe.targetOG) bits.push(`OG ${fmtGravity(recipe.targetOG)}`);
  if (recipe.targetFG) bits.push(`FG ${fmtGravity(recipe.targetFG)}`);
  if (recipe.firstBrewed) bits.push(`First brewed ${recipe.firstBrewed}`);
  if (!bits.length) return null;
  return panel('The published numbers',
               el('p', 'panel__note', bits.join(' · ')));
}

/** 1052 -> "1.052", the way gravity is written on a recipe sheet. */
function fmtGravity(points) {
  const s = String(points);
  return s.length === 4 ? `1.${s.slice(1)}` : s;
}


export function renderLibraryItem() {
  const body  = document.getElementById('libitem-body');
  const title = document.getElementById('libitem-title');
  if (!body) return;

  const recipe = getSelectedLibraryRecipe();

  if (!recipe) {
    if (title) title.textContent = 'Library recipe';
    body.replaceChildren(
      el('p', 'placeholder-note', 'No recipe chosen. Go back and tap one.')
    );
    return;
  }

  if (title) title.textContent = recipe.name;

  const parts = [];

  const taste = tastePanel(recipe);
  if (taste) parts.push(taste);

  const stats = statsPanel(recipe);
  if (stats) parts.push(stats);

  // The same panels as his own recipes get, so there is nothing new to
  // learn when he reads one.
  parts.push(...recipeDetailParts(recipe));

  if (recipe.source) {
    parts.push(panel('Where this came from',
      el('p', 'panel__note', `${recipe.source}. See data/README.md in the `
        + `project for the full list of sources and their terms.`)));
  }

  body.replaceChildren(...parts);

  // Say so if he already has it, rather than letting him add a second copy
  // without noticing.
  const note = document.getElementById('libitem-held');
  if (note) {
    const held = storage.recipeNamesHeld().has(recipe.name.trim().toLowerCase());
    note.hidden = !held;
    note.textContent = held
      ? 'A recipe with this name is already in your recipe box.'
      : '';
  }
}
