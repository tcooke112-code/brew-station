/* ==========================================================================
   Working Dog Brewery — ui.js
   --------------------------------------------------------------------------
   Drawing screens from data. This file reads through storage.js and never
   touches the browser's storage itself.

   Step 3 fills the Recipe Box. Steps 4, 5 and 7 add the other screens here.
   ========================================================================== */

import * as storage from './storage.js';
import {
  STYLES, METHODS, UNITS, INGREDIENT_KINDS, blankRecipe, fuzzySuggestions,
} from './model.js';
import { buildSteps } from './steps.js';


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
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}


/** The pretty label for a style id: 'ipa' -> 'IPA'. */
export function styleLabel(id) {
  return STYLES.find((s) => s.id === id)?.label ?? id;
}

/** The pretty label for a method id: 'all-grain' -> 'All-grain'. */
export function methodLabel(id) {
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
    el('span', undefined, styleLabel(recipe.style)),
    el('span', 'card__gal', `${recipe.batchGallons} gal`)
  );

  card.append(meta);
  return card;
}


/**
 * The rescue row for a search that matched nothing: up to a couple of
 * recipes within typo range, one tap away. Suggestions are proposals, not
 * matches — tapping one replaces the search, it adds nothing and changes
 * nothing stored.
 *
 * @param {object[]} recipes up to a couple of recipe-shaped objects
 * @param {(recipe: object) => void} onPick what a tap should do with one
 * @returns {HTMLElement}
 */
export function didYouMeanRow(recipes, onPick) {
  const holder = el('div', 'empty__suggest');
  if (!recipes.length) return holder;
  holder.append(el('p', 'empty__note', 'Did you mean:'));
  for (const recipe of recipes) {
    const button = el('button', 'btn btn--quiet', recipe.name);
    button.type = 'button';
    button.addEventListener('click', () => onPick(recipe));
    holder.append(button);
  }
  return holder;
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

  // A near miss is still a miss worth rescuing: names and ingredient words
  // within typo range get offered, one tap away. Tapping one replaces the
  // search — it adds nothing and changes nothing stored.
  if (searchText.trim()) {
    const suggestions = fuzzySuggestions(searchText, storage.listRecipes(), 2);
    if (suggestions.length) {
      holder.append(didYouMeanRow(suggestions, (recipe) => {
        const box = document.getElementById('search');
        if (box) box.value = recipe.name;
        setSearch(recipe.name);
      }));
    }
  }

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
export function panel(heading, ...contents) {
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


/**
 * Everything about one recipe, as a list of panels ready to be dropped onto
 * a screen.
 *
 * Returned rather than drawn, because two screens need it: Joel's own
 * recipe, and a library recipe he is deciding whether to keep. Building the
 * panels in one place means a library recipe is laid out exactly like one of
 * his own — and that there is one copy of this layout rather than two that
 * drift apart the first time one of them is improved.
 *
 * @param {object} recipe
 * @returns {HTMLElement[]}
 */
export function recipeDetailParts(recipe) {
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

  /* --- The generated brew-day steps --- */
  const steps = buildSteps(recipe);
  const list  = el('ol', 'steplist');

  for (const s of steps) {
    const item = el('li', 'steplist__item');
    item.append(el('span', 'steplist__title', s.title));

    const marks = el('span', 'steplist__marks');
    if (s.timerMinutes) {
      marks.append(el('span', 'tag tag--timer', `${s.timerMinutes} min timer`));
    }
    if (s.targetTempF) {
      marks.append(el('span', 'tag', `${s.targetTempF}°F`));
    }
    if (s.additions.length) {
      marks.append(el('span', 'tag tag--add',
        s.additions.length === 1 ? '1 addition' : `${s.additions.length} additions`));
    }
    if (marks.children.length) item.append(marks);

    list.append(item);
  }

  parts.push(panel(
    `Brew day steps — ${steps.length} of them`,
    el('p', 'panel__note',
       'Generated from this recipe. Water volumes and strike temperature are '
       + 'the usual rules of thumb, so adjust to suit your kettle.'),
    list
  ));

  return parts;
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
  body.replaceChildren(...recipeDetailParts(recipe));

  // The brew-day button tells the truth about the brew day's state. A
  // recipe with a brew day already part way through offers to pick it
  // up, not to start again — tapping START and being thrown back to
  // step one, running timer and all, was a real trap. The click handler
  // in app.js does the matching; starting over is still there, on
  // Discard in the home screen's banner, but it is never the silent
  // default.
  const startBtn = document.getElementById('start-brewday');
  if (startBtn) {
    const saved = storage.getBrewDay();
    startBtn.textContent = saved && saved.recipeId === recipe.id
      ? 'RESUME BREW DAY'
      : 'START BREW DAY';
  }
}


/* ==========================================================================
   THE RECIPE EDITOR
   --------------------------------------------------------------------------
   One form, used for both "add a new recipe" and (from Step 6) "change an
   existing one". It is built from a recipe object and read back into a
   recipe object, so the two jobs are the same job with a different
   starting point.

   HOW THE FORM KEEPS ITS DATA

   There is no running copy of the recipe being kept in step with every
   keystroke. The inputs on screen ARE the data, and readEditor() gathers
   them up when Save is pressed.

   The alternative — mirroring every field into a JavaScript object as it
   is typed — means two versions of the truth that can drift apart, and
   that drift is a classic source of "it showed the right thing but saved
   the wrong thing" bugs. Reading once, at the moment it matters, cannot
   drift.
   ========================================================================== */

/** The id of the recipe being edited, or null when adding a new one. */
let editingId = null;


/** A labelled text/number input. */
function fieldInput(label, { value = '', type = 'text', field, ...rest } = {}) {
  const wrap  = el('label', 'field');
  const input = document.createElement('input');

  input.className = 'field__input';
  input.type  = type;
  input.value = value ?? '';
  if (field) input.dataset.field = field;

  // On an iPad, this is what decides whether he gets a number pad or a
  // full keyboard. Worth setting on every number field.
  if (type === 'number') input.inputMode = 'decimal';

  for (const [key, val] of Object.entries(rest)) input.setAttribute(key, val);

  wrap.append(el('span', 'field__label', label), input);
  return wrap;
}


/** A labelled dropdown built from a list of {id, label}. */
function fieldSelect(label, options, chosen, field) {
  const wrap   = el('label', 'field');
  const select = document.createElement('select');

  select.className = 'field__input';
  if (field) select.dataset.field = field;

  for (const option of options) {
    const node = document.createElement('option');
    node.value = option.id ?? option;
    node.textContent = option.label ?? option;
    if (node.value === chosen) node.selected = true;
    select.append(node);
  }

  wrap.append(el('span', 'field__label', label), select);
  return wrap;
}


/** A small square button, used for removing a row. */
function removeButton(title) {
  const button = el('button', 'btn-remove', '✕');
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);
  return button;
}


/* --------------------------------------------------------------------------
   One ingredient row
   -------------------------------------------------------------------------- */

function ingredientRowEditor(ing = {}) {
  const row = el('div', 'row row--ingredient');

  row.append(
    fieldSelect('Kind', INGREDIENT_KINDS, ing.kind ?? 'grain', 'kind'),
    fieldInput('Amount', {
      type: 'number', value: ing.amount ?? '', field: 'amount',
      min: '0', step: '0.05', placeholder: '1',
    }),
    fieldSelect('Unit', UNITS, ing.unit ?? 'lb', 'unit'),
    fieldInput('Name', {
      value: ing.name ?? '', field: 'name', placeholder: 'Centennial',
    }),
    fieldInput('Boil minute', {
      type: 'number',
      value: ing.atMinute ?? '',
      field: 'atMinute',
      min: '0', step: '1', placeholder: 'blank',
    }),
    removeButton('Remove this ingredient')
  );

  return row;
}


/* --------------------------------------------------------------------------
   One fermentation stage row
   -------------------------------------------------------------------------- */

function stageRowEditor(stage = {}) {
  const row = el('div', 'row row--stage');

  row.append(
    fieldSelect('Stage', ['primary', 'secondary', 'conditioning'],
                stage.stage ?? 'primary', 'stage'),
    fieldInput('Days', {
      type: 'number', value: stage.days ?? '', field: 'days', min: '0', step: '1',
    }),
    fieldInput('Temp °F', {
      type: 'number', value: stage.tempF ?? '', field: 'tempF', min: '0', step: '1',
    }),
    removeButton('Remove this stage')
  );

  return row;
}


/* --------------------------------------------------------------------------
   Draw the whole form
   -------------------------------------------------------------------------- */

/**
 * @param {object|null} recipe - the recipe to edit, or null to add a new one
 */
export function renderEditor(recipe = null) {
  const body = document.getElementById('editor-body');
  if (!body) return;

  const draft = recipe ? structuredClone(recipe) : blankRecipe();
  editingId = recipe ? recipe.id : null;

  document.getElementById('editor-title').textContent =
    recipe ? 'Edit Recipe' : 'New Recipe';

  const parts = [];

  /* --- Where validation messages appear. Empty and hidden until Save
         finds something wrong. --- */
  const problems = el('div', 'problems');
  problems.id = 'editor-problems';
  problems.hidden = true;
  parts.push(problems);

  /* --- The basics --- */
  const basics = el('div', 'panel');
  basics.append(
    el('h2', 'panel__head', 'The basics'),
    fieldInput('Recipe name', {
      value: draft.name, field: 'name', placeholder: 'Barn Burner IPA',
    }),
    fieldSelect('Style', STYLES, draft.style, 'style'),
  );

  // Extract or all-grain, as two big buttons rather than a dropdown: it is
  // the one choice that changes the whole brew day, so it should be visible
  // at a glance rather than folded away.
  const typeField = el('div', 'field');
  const toggle = el('div', 'toggle');
  toggle.id = 'method-toggle';
  for (const method of METHODS) {
    const option = el('button', 'toggle__opt', method.label);
    option.type = 'button';
    option.dataset.method = method.id;
    if (method.id === draft.method) option.classList.add('is-on');
    toggle.append(option);
  }
  typeField.append(el('span', 'field__label', 'Type'), toggle);
  basics.append(typeField);

  basics.append(fieldInput('Batch size (US gallons)', {
    type: 'number', value: draft.batchGallons, field: 'batchGallons',
    min: '0.5', step: '0.5',
  }));

  parts.push(basics);

  /* --- Mash and boil. The mash block is hidden for extract recipes,
         because an extract brewer has no mash to set. --- */
  const process = el('div', 'panel');
  process.append(el('h2', 'panel__head', 'Mash & boil'));

  const mashBlock = el('div', 'row row--mash');
  mashBlock.id = 'mash-block';
  mashBlock.append(
    fieldInput('Mash temp °F', {
      type: 'number', value: draft.mash?.tempF ?? 152, field: 'mashTempF',
      min: '0', step: '1',
    }),
    fieldInput('Mash minutes', {
      type: 'number', value: draft.mash?.minutes ?? 60, field: 'mashMinutes',
      min: '0', step: '1',
    }),
  );
  mashBlock.hidden = draft.method !== 'all-grain';
  process.append(mashBlock);

  process.append(fieldInput('Boil minutes', {
    type: 'number', value: draft.boilMinutes, field: 'boilMinutes',
    min: '0', step: '1',
  }));

  parts.push(process);

  /* --- Ingredients --- */
  const ingPanel = el('div', 'panel');
  ingPanel.append(
    el('h2', 'panel__head', 'Ingredients'),
    el('p', 'panel__note',
       'Leave "Boil minute" blank unless it goes into the boil. ' +
       'It counts down: 60 means the start of a 60-minute boil, 0 means flameout.')
  );

  const ingList = el('div', 'rows');
  ingList.id = 'ingredient-rows';
  for (const ing of draft.ingredients) ingList.append(ingredientRowEditor(ing));
  ingPanel.append(ingList);

  const addIng = el('button', 'btn btn--quiet', '+ Add ingredient');
  addIng.type = 'button';
  addIng.id = 'add-ingredient';
  ingPanel.append(addIng);

  parts.push(ingPanel);

  /* --- Fermentation --- */
  const fermPanel = el('div', 'panel');
  fermPanel.append(el('h2', 'panel__head', 'Fermentation plan'));

  const stageList = el('div', 'rows');
  stageList.id = 'stage-rows';
  for (const stage of draft.fermentation) stageList.append(stageRowEditor(stage));
  fermPanel.append(stageList);

  const addStage = el('button', 'btn btn--quiet', '+ Add stage');
  addStage.type = 'button';
  addStage.id = 'add-stage';
  fermPanel.append(addStage);

  parts.push(fermPanel);

  /* --- Notes --- */
  const notesPanel = el('div', 'panel');
  const notes = document.createElement('textarea');
  notes.className = 'field__input field__input--area';
  notes.dataset.field = 'notes';
  notes.rows = 3;
  notes.value = draft.notes ?? '';
  notes.placeholder = 'Anything worth remembering next time.';
  notesPanel.append(el('h2', 'panel__head', 'Notes'), notes);
  parts.push(notesPanel);

  body.replaceChildren(...parts);
  body.scrollTop = 0;
}


/* --------------------------------------------------------------------------
   Reading the form back into a recipe
   -------------------------------------------------------------------------- */

/** The value of one field inside a container, as text. */
function fieldValue(root, field) {
  return root.querySelector(`[data-field="${field}"]`)?.value ?? '';
}

/** The value of one field as a number, or null when it was left blank. */
function numberValue(root, field) {
  const raw = fieldValue(root, field).trim();
  if (raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}


/**
 * Gather the whole form into a recipe object.
 * @returns {object} a recipe, not yet validated
 */
export function readEditor() {
  const body = document.getElementById('editor-body');

  const method = body.querySelector('#method-toggle .is-on')?.dataset.method
              ?? 'all-grain';

  const ingredients = [...body.querySelectorAll('#ingredient-rows .row')]
    .map((row) => ({
      kind:     fieldValue(row, 'kind'),
      amount:   numberValue(row, 'amount'),
      unit:     fieldValue(row, 'unit'),
      name:     fieldValue(row, 'name').trim(),
      // Blank means "not a boil addition", which is different from zero —
      // zero means flameout. numberValue keeps those apart.
      atMinute: numberValue(row, 'atMinute'),
    }))
    // Drop rows the brewer added and then left completely empty, rather
    // than failing validation over a row he never filled in.
    .filter((ing) => ing.name !== '' || ing.amount !== null);

  const fermentation = [...body.querySelectorAll('#stage-rows .row')]
    .map((row) => ({
      stage: fieldValue(row, 'stage'),
      days:  numberValue(row, 'days'),
      tempF: numberValue(row, 'tempF'),
    }))
    .filter((s) => s.days !== null || s.tempF !== null);

  const recipe = {
    id:           editingId ?? undefined,
    name:         fieldValue(body, 'name').trim(),
    style:        fieldValue(body, 'style'),
    method,
    batchGallons: numberValue(body, 'batchGallons'),
    boilMinutes:  numberValue(body, 'boilMinutes'),
    mash:         method === 'all-grain'
                    ? { tempF:   numberValue(body, 'mashTempF'),
                        minutes: numberValue(body, 'mashMinutes') }
                    : null,
    ingredients,
    fermentation,
    notes:        fieldValue(body, 'notes').trim(),
    customSteps:  null,
  };

  return recipe;
}


/** The id being edited, or null when this is a new recipe. */
export function getEditingId() {
  return editingId;
}


/* --------------------------------------------------------------------------
   Showing what is wrong
   -------------------------------------------------------------------------- */

/**
 * @param {string[]} problems - from validateRecipe()
 */
export function showEditorProblems(problems) {
  const box = document.getElementById('editor-problems');
  if (!box) return;

  box.replaceChildren();

  if (problems.length === 0) {
    box.hidden = true;
    return;
  }

  box.hidden = false;
  box.append(el('h2', 'problems__head',
    problems.length === 1
      ? 'One thing needs fixing:'
      : `${problems.length} things need fixing:`));

  const list = el('ul', 'problems__list');
  for (const problem of problems) list.append(el('li', undefined, problem));
  box.append(list);

  // Put the messages where he is looking, rather than leaving him to
  // wonder why Save did nothing.
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* --------------------------------------------------------------------------
   The extract / all-grain switch
   -------------------------------------------------------------------------- */

/** Show or hide the mash fields to match the chosen method. */
export function setEditorMethod(methodId) {
  const toggle = document.getElementById('method-toggle');
  if (!toggle) return;

  for (const option of toggle.children) {
    option.classList.toggle('is-on', option.dataset.method === methodId);
  }

  const mash = document.getElementById('mash-block');
  if (mash) mash.hidden = methodId !== 'all-grain';
}


/** Add an empty ingredient row and put the cursor in its name box. */
export function addIngredientRow() {
  const list = document.getElementById('ingredient-rows');
  const row  = ingredientRowEditor();
  list.append(row);
  row.querySelector('[data-field="name"]').focus();
}


/** Add an empty fermentation stage row. */
export function addStageRow() {
  const list = document.getElementById('stage-rows');
  list.append(stageRowEditor({ stage: 'secondary', days: 7, tempF: 68 }));
}


/* ==========================================================================
   THE CONFIRMATION DIALOG
   --------------------------------------------------------------------------
   Asking "are you sure?" before anything that cannot be undone.

   The browser has its own confirm() popup, which would have been one line.
   This is used instead for two reasons: the native one renders in small
   system text, which is exactly wrong for a screen meant to be read from
   three feet away, and on an iPad home-screen app it looks like the web
   page has broken out of the app. A themed dialog stays in the app's own
   voice and type size.
   ========================================================================== */

/**
 * Ask the brewer to confirm something.
 *
 * Returns a PROMISE — a value that is not ready yet. The caller writes
 * `await askConfirm(...)` and the next line does not run until he has
 * answered. That reads top-to-bottom like ordinary instructions, instead
 * of scattering the "what happens next" into a callback.
 *
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.body
 * @param {string} [options.confirmLabel]
 * @param {string} [options.cancelLabel]
 * @returns {Promise<boolean>} true if he confirmed
 */
/**
 * Ask a question with any number of answers.
 *
 * Returns a PROMISE — a value that is not ready yet. The caller writes
 * `await askChoice(...)` and the next line does not run until he has
 * answered. That reads top to bottom like ordinary instructions, instead
 * of scattering "what happens next" into a callback.
 *
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.body
 * @param {{id: string, label: string, kind?: 'danger'|'quiet'|'big'}[]} options.choices
 *        The LAST one is the safe answer: it gets the focus, and it is
 *        what Escape or a tap outside counts as.
 * @returns {Promise<string|null>} the chosen id, or null if dismissed
 */
export function askChoice({ title, body, choices }) {
  const dialog  = document.getElementById('confirm-dialog');
  const buttons = document.getElementById('confirm-buttons');

  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-body').textContent  = body;

  buttons.replaceChildren();

  return new Promise((resolve) => {
    let settled = false;

    function finish(answer) {
      if (settled) return;
      settled = true;
      dialog.removeEventListener('close', onClose);
      dialog.close();
      resolve(answer);
    }

    // Escape, or tapping outside, counts as the safe answer — which for a
    // question like "delete this?" means changing nothing.
    const onClose = () => finish(null);

    for (const choice of choices) {
      const button = el('button',
        `btn btn--${choice.kind ?? 'quiet'}`, choice.label);
      button.type = 'button';
      button.dataset.choice = choice.id;
      button.addEventListener('click', () => finish(choice.id));
      buttons.append(button);
    }

    dialog.addEventListener('close', onClose);
    dialog.showModal();

    // Start on the safe button, so a stray Enter does the harmless thing.
    buttons.lastElementChild?.focus();
  });
}


/**
 * The common case: one question, yes or no.
 * @returns {Promise<boolean>}
 */
export async function askConfirm({
  title, body, confirmLabel = 'Delete', cancelLabel = 'Keep it',
}) {
  const answer = await askChoice({
    title, body,
    choices: [
      { id: 'yes', label: confirmLabel, kind: 'danger' },
      { id: 'no',  label: cancelLabel,  kind: 'quiet'  },
    ],
  });
  return answer === 'yes';
}


/** Forget which recipe was being looked at — after deleting it, say. */
export function clearSelectedRecipe() {
  selectedId = null;
}


/* ==========================================================================
   THE TOAST
   --------------------------------------------------------------------------
   The dialog's quiet cousin. "Progress saved", "Added to my recipes":
   things that went well, said once, for a moment, without demanding an
   answer. A dialog for these would be a question with no question in it.
   ========================================================================== */

let toastTimer = null;

/**
 * Show a brief confirmation. Two in quick succession replace each other
 * rather than queueing — the second one is the news.
 * @param {string} message
 */
export function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  toast.textContent = message;
  toast.hidden = false;

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}


/* ==========================================================================
   THE RESUME BANNER
   --------------------------------------------------------------------------
   Shown at the top of the Recipe Box when a brew day was left part way
   through. It is the first thing he sees on opening the app, because if a
   brew day is half done that is certainly what he came back for.
   ========================================================================== */

/**
 * @param {object|null} saved - from brewday.savedBrewDay()
 */
export function renderResumeBanner(saved) {
  const banner = document.getElementById('resume-banner');
  if (!banner) return;

  if (!saved) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }

  banner.hidden = false;
  banner.replaceChildren();

  const text = el('div', 'resume__text');
  text.append(
    el('p', 'resume__head', 'Brew day in progress'),
    el('p', 'resume__note',
       `${saved.recipe.name} — step ${saved.stepIndex + 1} of ${saved.total}`
       + (saved.startedAt ? `, started ${whenish(saved.startedAt)}` : ''))
  );

  const resume = el('button', 'btn btn--big', 'RESUME');
  resume.type = 'button';
  resume.id = 'resume-brewday';

  const discard = el('button', 'btn btn--quiet', 'Discard');
  discard.type = 'button';
  discard.id = 'discard-brewday';

  const buttons = el('div', 'resume__buttons');
  buttons.append(resume, discard);

  banner.append(text, buttons);
}


/**
 * "today at 2:05 pm", "yesterday at 9:30 am", or a date.
 * Brew days run long and get abandoned overnight, so "which day" matters
 * more than the exact hour.
 */
function whenish(isoDate) {
  const then = new Date(isoDate);
  if (Number.isNaN(then.getTime())) return '';

  const time = then.toLocaleTimeString(undefined,
    { hour: 'numeric', minute: '2-digit' });

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const daysAgo = Math.floor((startOfToday - then) / 86400000) + 1;

  if (then >= startOfToday)  return `today at ${time}`;
  if (daysAgo === 1)         return `yesterday at ${time}`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
