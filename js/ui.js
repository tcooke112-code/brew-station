/* ==========================================================================
   Joel's Brew Barn — ui.js
   --------------------------------------------------------------------------
   Drawing screens from data. This file reads through storage.js and never
   touches the browser's storage itself.

   Step 3 fills the Recipe Box. Steps 4, 5 and 7 add the other screens here.
   ========================================================================== */

import * as storage from './storage.js';
import { STYLES, METHODS } from './model.js';


/* --------------------------------------------------------------------------
   What the Recipe Box is currently showing.

   This is VIEW state, not stored data: which filter is pressed is a
   passing thing, not something worth keeping in Joel's recipe box. It lives
   here, resets on reload, and never reaches storage.js.
   -------------------------------------------------------------------------- */

let activeStyle = 'all';
let searchText  = '';

/** The recipe the detail and brew-day screens are about. */
let selectedId = null;


/* --------------------------------------------------------------------------
   A small helper, used everywhere below.
   -------------------------------------------------------------------------- */

/**
 * Make an element.
 *
 * Note it sets `textContent`, never `innerHTML`. Recipe names are typed by
 * a human, and a beer called "Hops & Dreams <IPA>" would break a page built
 * by pasting text into HTML. textContent treats the name as plain words, so
 * any punctuation Joel types just works.
 *
 * @param {string} tag       - 'div', 'span', 'button'...
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}


/** The pretty label for a style id: 'ipa' -> 'IPA'. */
function styleLabel(id) {
  return STYLES.find((s) => s.id === id)?.label ?? id;
}

/** The pretty label for a method id: 'all-grain' -> 'All-grain'. */
function methodLabel(id) {
  return METHODS.find((m) => m.id === id)?.label ?? id;
}


/* ==========================================================================
   THE STYLE FILTER BUTTONS
   --------------------------------------------------------------------------
   Built from the STYLES list in model.js rather than typed into the HTML.
   That is what makes adding a ninth style genuinely a one-line change: add
   it to STYLES and its button appears here, its name appears in the editor
   dropdown, and the filter works, with no other edits.
   ========================================================================== */

export function renderFilters() {
  const holder = document.getElementById('filters');
  holder.replaceChildren();

  // 'All' first, then one per style.
  const options = [{ id: 'all', label: 'All' }, ...STYLES];

  for (const option of options) {
    const button = el('button', 'chip', option.label);
    button.dataset.filter = option.id;
    button.type = 'button';
    if (option.id === activeStyle) button.classList.add('is-on');
    holder.append(button);
  }
}


/* ==========================================================================
   THE RECIPE CARDS
   ========================================================================== */

/**
 * The recipes that pass the current filter and search, sorted for reading.
 * @returns {object[]}
 */
function visibleRecipes() {
  const needle = searchText.trim().toLowerCase();

  return storage.listRecipes()
    .filter((r) => activeStyle === 'all' || r.style === activeStyle)
    .filter((r) => needle === '' || r.name.toLowerCase().includes(needle))
    // A–Z, because a brewer looking for a recipe knows its name, not when
    // he typed it in. localeCompare sorts the way a person would, rather
    // than putting all the capital letters before all the lower-case ones.
    .sort((a, b) => a.name.localeCompare(b.name));
}


/** One recipe card. */
function recipeCard(recipe) {
  const card = el('button', 'card');
  card.type = 'button';
  card.dataset.go = 'detail';      // the navigation listener in app.js sees this
  card.dataset.id = recipe.id;

  card.append(el('span', 'card__name', recipe.name));

  const meta  = el('span', 'card__meta');
  const badge = el('span', 'badge', methodLabel(recipe.method).toUpperCase());
  if (recipe.method === 'extract') badge.classList.add('badge--alt');

  meta.append(
    badge,
    el('span', undefined,
       `${styleLabel(recipe.style)} · ${recipe.batchGallons} gal`)
  );

  card.append(meta);
  return card;
}


/**
 * Something helpful when there are no cards to show.
 * The two reasons are different problems and deserve different answers:
 * an empty recipe box needs a nudge to add one, while a filter that matches
 * nothing needs a way back out.
 */
function emptyMessage() {
  const total = storage.listRecipes().length;
  const holder = el('div', 'empty');

  if (total === 0) {
    holder.append(
      el('p', 'empty__head', 'The recipe box is empty.'),
      el('p', 'empty__note', 'Tap + New Recipe to add the first one.')
    );
    return holder;
  }

  const what = searchText.trim()
    ? `No recipe matches "${searchText.trim()}".`
    : `No ${styleLabel(activeStyle)} recipes yet.`;

  holder.append(el('p', 'empty__head', what));

  const clear = el('button', 'btn btn--quiet', 'Show all recipes');
  clear.type = 'button';
  clear.id = 'clear-filters';
  holder.append(clear);

  return holder;
}


/**
 * Draw the Recipe Box from what is actually stored.
 * Called on load, and again after every change.
 */
export function renderRecipeBox() {
  const holder = document.getElementById('recipe-cards');
  const recipes = visibleRecipes();

  // replaceChildren() empties the list and refills it in one go. Rebuilding
  // the whole list on every change sounds wasteful, but with a few dozen
  // recipes it is instant, and it means there is only ever ONE way the list
  // can look: whatever the data says. No partial updates to get out of step.
  holder.replaceChildren();

  if (recipes.length === 0) {
    holder.append(emptyMessage());
  } else {
    for (const recipe of recipes) holder.append(recipeCard(recipe));
  }

  renderCount(recipes.length);
}


/** "4 recipes" under the search box, so the filters visibly do something. */
function renderCount(shown) {
  const total = storage.listRecipes().length;
  const label = document.getElementById('recipe-count');

  if (shown === total) {
    label.textContent = total === 1 ? '1 recipe' : `${total} recipes`;
  } else {
    label.textContent = `${shown} of ${total} recipes`;
  }
}


/* ==========================================================================
   CHANGING WHAT IS SHOWN
   ========================================================================== */

export function setStyleFilter(styleId) {
  activeStyle = styleId;

  for (const chip of document.querySelectorAll('#filters .chip')) {
    chip.classList.toggle('is-on', chip.dataset.filter === styleId);
  }

  renderRecipeBox();
}


export function setSearch(text) {
  searchText = text;
  renderRecipeBox();
}


export function clearFilters() {
  searchText = '';
  document.getElementById('search').value = '';
  setStyleFilter('all');
}


/* ==========================================================================
   WHICH RECIPE IS BEING LOOKED AT
   --------------------------------------------------------------------------
   Steps 4 and 8 build the detail and brew-day screens on top of this.
   ========================================================================== */

export function setSelectedRecipe(id) {
  selectedId = id;
  renderRecipeDetail();
}

export function getSelectedRecipe() {
  return selectedId ? storage.getRecipe(selectedId) : null;
}


/* ==========================================================================
   THE RECIPE DETAIL SCREEN
   --------------------------------------------------------------------------
   Everything about one recipe, read-only. The job here is that every figure
   on screen matches what is stored, and that nothing shows an empty box
   where it has nothing to say.
   ========================================================================== */

/**
 * When an ingredient goes into the boil, in brewers' shorthand.
 *
 * `atMinute` counts down the boil, so 60 on a 60-minute boil means "right
 * at the start" and 0 means "when the heat goes off". Spelling those two
 * ends out loud is clearer than making Joel work them out mid-brew.
 */
function timingLabel(ing, recipe) {
  if (ing.atMinute === null || ing.atMinute === undefined) return '';
  if (ing.atMinute === 0) return 'at flameout';
  if (ing.atMinute === recipe.boilMinutes) return `${ing.atMinute} min · start of boil`;
  return `${ing.atMinute} min`;
}


/** The ingredient groups, in the order Joel meets them on brew day. */
function ingredientGroups(recipe) {
  const grainLabel = recipe.method === 'all-grain' ? 'Mash grain' : 'Steeping grain';

  return [
    { kind: 'grain',   label: grainLabel    },
    { kind: 'extract', label: 'Malt extract' },
    { kind: 'hop',     label: 'Hops'         },
    { kind: 'other',   label: 'Other'        },
    { kind: 'yeast',   label: 'Yeast'        },
  ]
    .map((group) => ({
      ...group,
      items: recipe.ingredients.filter((ing) => ing.kind === group.kind),
    }))
    .filter((group) => group.items.length > 0);   // no empty headings
}


/** One "11 lb · 2-Row Pale Malt · 60 min" line. */
function ingredientRow(ing, recipe) {
  const row = el('div', 'ing');
  row.append(
    el('span', 'ing__amount', `${Number(ing.amount)} ${ing.unit}`),
    el('span', 'ing__name', ing.name),
    el('span', 'ing__timing', timingLabel(ing, recipe))
  );
  return row;
}


/** A panel with a heading and whatever is passed in. */
function panel(heading, ...contents) {
  const box = el('div', 'panel');
  box.append(el('h2', 'panel__head', heading), ...contents);
  return box;
}


/** A "label: value" line inside a panel. */
function factLine(label, value) {
  const line = el('div', 'fact');
  line.append(
    el('span', 'fact__label', label),
    el('span', 'fact__value', value)
  );
  return line;
}


export function renderRecipeDetail() {
  const body = document.getElementById('detail-body');
  if (!body) return;

  const recipe = getSelectedRecipe();
  const title  = document.getElementById('detail-title');

  // The recipe may have been deleted while we were looking at it.
  if (!recipe) {
    if (title) title.textContent = 'Recipe';
    body.replaceChildren(
      el('p', 'placeholder-note', 'No recipe chosen. Go back and tap one.')
    );
    return;
  }

  if (title) title.textContent = recipe.name;

  const parts = [];

  /* --- Summary strip: the three things you check first --- */
  const summary = el('div', 'summary');
  const badge = el('span', 'badge', methodLabel(recipe.method).toUpperCase());
  if (recipe.method === 'extract') badge.classList.add('badge--alt');
  summary.append(
    badge,
    el('span', 'summary__item', styleLabel(recipe.style)),
    el('span', 'summary__item', `${recipe.batchGallons} gallons`)
  );
  parts.push(summary);

  /* --- Ingredients, grouped --- */
  const groups = [];
  for (const group of ingredientGroups(recipe)) {
    groups.push(el('h3', 'ing__group', group.label));
    for (const ing of group.items) groups.push(ingredientRow(ing, recipe));
  }

  parts.push(
    groups.length
      ? panel('Ingredients', ...groups)
      : panel('Ingredients', el('p', 'placeholder-note', 'No ingredients yet.'))
  );

  /* --- Mash and boil. Extract recipes have no mash, so they get a
         different line rather than an empty one. --- */
  const process = [];

  if (recipe.method === 'all-grain' && recipe.mash) {
    process.push(factLine('Mash', `${recipe.mash.tempF}°F for ${recipe.mash.minutes} min`));
  } else {
    const steeping = recipe.ingredients.filter((i) => i.kind === 'grain');
    process.push(factLine(
      'Mash',
      steeping.length
        ? 'None — steep the grains instead'
        : 'None — extract recipe'
    ));
  }

  process.push(factLine('Boil', `${recipe.boilMinutes} min`));

  const additions = recipe.ingredients
    .filter((i) => i.atMinute !== null && i.atMinute !== undefined).length;
  if (additions) {
    process.push(factLine(
      'Boil additions',
      additions === 1 ? '1 addition' : `${additions} additions`
    ));
  }

  parts.push(panel('Mash & boil', ...process));

  /* --- Fermentation plan --- */
  const stages = recipe.fermentation.map((stage) => {
    const name = stage.stage.charAt(0).toUpperCase() + stage.stage.slice(1);
    return factLine(name, `${stage.days} days at ${stage.tempF}°F`);
  });

  const totalDays = recipe.fermentation.reduce((sum, s) => sum + (s.days || 0), 0);
  if (recipe.fermentation.length > 1) {
    stages.push(factLine('Total', `${totalDays} days`));
  }

  parts.push(panel('Fermentation plan', ...stages));

  /* --- Notes, only when there are some --- */
  if (recipe.notes && recipe.notes.trim()) {
    parts.push(panel('Notes', el('p', 'panel__note', recipe.notes)));
  }

  /* --- Steps preview, built in Step 7 --- */
  parts.push(panel(
    'Brew day steps',
    el('p', 'placeholder-note',
       'A preview of the generated steps. Built in Step 7.')
  ));

  body.replaceChildren(...parts);
}
