/* ==========================================================================
   Joel's Brew Barn — app.js
   --------------------------------------------------------------------------
   This file's one job is NAVIGATION: deciding which of the five screens is
   on show. It deliberately knows nothing about recipes or storage — that
   separation is what lets the data layer move to the Raspberry Pi later
   without touching the screens.

   In Step 1 it also does two small cosmetic jobs (the filter buttons and
   the text-size setting) purely so you have something real to click.

   Step 2 adds the console hand-holds at the bottom, and makes the text-size
   setting actually remember itself.
   ========================================================================== */

import * as storage from './storage.js';
import * as model   from './model.js';
import * as ui      from './ui.js';

/* The five screens, by the short name used in the HTML's data-go="..." */
const SCREENS = {
  box:      'screen-box',
  detail:   'screen-detail',
  editor:   'screen-editor',
  brewday:  'screen-brewday',
  settings: 'screen-settings',
};

/* Remembering where we came from, so Cancel and Back can return there
   instead of always dumping you on the home screen. */
let previousScreen = 'box';
let currentScreen  = 'box';


/**
 * Show one screen and hide the other four.
 * @param {string} name - one of the keys of SCREENS
 */
function showScreen(name) {
  const id = SCREENS[name];
  if (!id) {
    console.warn('No such screen:', name);
    return;
  }

  // Hide every screen, then show the wanted one. Simple and impossible to
  // get into a state where two are visible at once.
  for (const screenId of Object.values(SCREENS)) {
    document.getElementById(screenId).classList.remove('is-active');
  }
  document.getElementById(id).classList.add('is-active');

  previousScreen = currentScreen;
  currentScreen  = name;

  // A screen you return to should start at the top, not halfway down where
  // you left it.
  document.getElementById(id).querySelector('.screen__body').scrollTop = 0;
}


/* --------------------------------------------------------------------------
   Navigation by one listener
   --------------------------------------------------------------------------
   Rather than attaching a handler to each button, we listen once on the
   whole document and ask what was clicked. This is called event delegation.
   It matters here because Steps 3 and onward will create recipe cards after
   this code has already run — and buttons that do not exist yet cannot have
   handlers attached to them. One listener on the document catches them all.
   -------------------------------------------------------------------------- */

document.addEventListener('click', (event) => {

  // .closest() walks up from whatever was actually clicked (possibly a
  // <span> inside a button) until it finds an element with data-go.
  const navButton = event.target.closest('[data-go]');
  if (navButton) {
    // A recipe card carries the id of the recipe it stands for, so the
    // screen we are about to open knows which one to show.
    if (navButton.dataset.id) ui.setSelectedRecipe(navButton.dataset.id);

    // Opening the editor always starts it fresh. Step 6 adds the other
    // way in, where Edit hands it an existing recipe to start from.
    if (navButton.dataset.go === 'editor') ui.renderEditor(null);

    showScreen(navButton.dataset.go);
    return;
  }

  // --- Style filter buttons ---
  const chip = event.target.closest('.chip');
  if (chip) {
    ui.setStyleFilter(chip.dataset.filter);
    return;
  }

  // --- "Show all recipes", offered when a filter matches nothing ---
  if (event.target.closest('#clear-filters')) {
    ui.clearFilters();
    return;
  }

  // --- Editor: extract / all-grain. Changing this shows or hides the
  // mash fields, so it cannot be left to the generic toggle below. ---
  const methodOption = event.target.closest('#method-toggle [data-method]');
  if (methodOption) {
    ui.setEditorMethod(methodOption.dataset.method);
    return;
  }

  // --- Editor: adding and removing rows ---
  if (event.target.closest('#add-ingredient')) { ui.addIngredientRow(); return; }
  if (event.target.closest('#add-stage'))      { ui.addStageRow();      return; }

  const remove = event.target.closest('.btn-remove');
  if (remove) {
    remove.closest('.row').remove();
    return;
  }

  // --- Text size. This one genuinely works. Changing the font-size on
  // <html> rescales every --size-* in the stylesheet at once, because they
  // are all measured in rem. ---
  const sizeButton = event.target.closest('[data-size]');
  if (sizeButton) {
    applyTextSize(Number(sizeButton.dataset.size));
    storage.updateSettings({ textSize: Number(sizeButton.dataset.size) });
    return;
  }

  // --- Any other one-of-many button row (Extract / All-grain, and so on) ---
  const toggle = event.target.closest('.toggle__opt');
  if (toggle) {
    for (const other of toggle.parentElement.children) {
      other.classList.remove('is-on');
    }
    toggle.classList.add('is-on');
  }
});


/* --------------------------------------------------------------------------
   Text size
   --------------------------------------------------------------------------
   Changing the font-size on <html> rescales every --size-* in the
   stylesheet at once, because they are all measured in rem.
   -------------------------------------------------------------------------- */

function applyTextSize(px) {
  document.documentElement.style.fontSize = px + 'px';

  for (const button of document.querySelectorAll('[data-size]')) {
    button.classList.toggle('is-on', Number(button.dataset.size) === px);
  }
}

// Put back whatever was chosen last time.
applyTextSize(storage.getSettings().textSize ?? 16);


/* --------------------------------------------------------------------------
   Editing an existing recipe
   --------------------------------------------------------------------------
   The same form as "+ New Recipe", handed a recipe to start from instead
   of a blank one. That is the whole difference.
   -------------------------------------------------------------------------- */

document.getElementById('edit-recipe').addEventListener('click', () => {
  const recipe = ui.getSelectedRecipe();
  if (!recipe) return;

  ui.renderEditor(recipe);
  showScreen('editor');
});


/* --------------------------------------------------------------------------
   Deleting a recipe
   --------------------------------------------------------------------------
   `async` marks a function that waits for something part way through, and
   `await` is where it waits. Here it waits for the brewer to answer the
   dialog before going any further.
   -------------------------------------------------------------------------- */

document.getElementById('delete-recipe').addEventListener('click', async () => {
  const recipe = ui.getSelectedRecipe();
  if (!recipe) return;

  const sure = await ui.askConfirm({
    title: `Delete "${recipe.name}"?`,
    body:  'This cannot be undone. If you have a backup file, it can be '
         + 'imported again from Settings.',
    confirmLabel: 'Delete it',
    cancelLabel:  'Keep it',
  });

  if (!sure) return;

  storage.deleteRecipe(recipe.id);
  ui.clearSelectedRecipe();
  ui.renderRecipeBox();
  showScreen('box');
});


/* --------------------------------------------------------------------------
   Saving a recipe
   --------------------------------------------------------------------------
   The one place where what is on screen becomes what is stored.
   -------------------------------------------------------------------------- */

/* Cancel goes back where he came from: to the recipe if he was editing
   one, to the list if he was adding a new one. Always landing on the list
   would make "Edit, then change my mind" lose his place. */
document.getElementById('cancel-edit').addEventListener('click', () => {
  showScreen(ui.getEditingId() ? 'detail' : 'box');
});


document.getElementById('save-recipe').addEventListener('click', () => {
  const draft    = ui.readEditor();
  const problems = model.validateRecipe(draft);

  // Refuse, and say why. Every problem at once, so he is not sent round
  // the loop three times for three mistakes.
  if (problems.length > 0) {
    ui.showEditorProblems(problems);
    return;
  }

  ui.showEditorProblems([]);

  const editingId = ui.getEditingId();
  const saved = editingId
    ? storage.updateRecipe(editingId, draft)
    : storage.addRecipe(draft);

  // Show him the recipe he just saved, rather than dropping him back into
  // the list to find it.
  ui.renderRecipeBox();
  ui.setSelectedRecipe(saved.id);
  showScreen('detail');
});


/* --------------------------------------------------------------------------
   Search
   --------------------------------------------------------------------------
   The `input` event fires on every keystroke, so the list narrows as Joel
   types rather than making him press Enter.
   -------------------------------------------------------------------------- */

document.getElementById('search').addEventListener('input', (event) => {
  ui.setSearch(event.target.value);
});


/* --------------------------------------------------------------------------
   First paint
   -------------------------------------------------------------------------- */

ui.renderFilters();
ui.renderRecipeBox();


/* --------------------------------------------------------------------------
   Brew day Next and Back
   --------------------------------------------------------------------------
   A pretend 17-step walk, so the buttons do something visible today. Step 8
   replaces this with the real generated step list and the resume logic.
   -------------------------------------------------------------------------- */

const FAKE_TOTAL = 17;
let fakeStep = 4;

function paintFakeStep() {
  document.getElementById('bd-counter').textContent =
    `Step ${fakeStep} of ${FAKE_TOTAL}`;

  // Greyed out rather than hidden: a button that vanishes moves everything
  // next to it, and a moving target is the last thing you want under a
  // wet hand.
  document.getElementById('bd-back').disabled = (fakeStep === 1);
  document.getElementById('bd-next').disabled = (fakeStep === FAKE_TOTAL);
}

document.getElementById('bd-next').addEventListener('click', () => {
  if (fakeStep < FAKE_TOTAL) { fakeStep++; paintFakeStep(); }
});

document.getElementById('bd-back').addEventListener('click', () => {
  if (fakeStep > 1) { fakeStep--; paintFakeStep(); }
});

paintFakeStep();


/* --------------------------------------------------------------------------
   Hand-holds for testing from the browser console
   --------------------------------------------------------------------------
   Nothing in the app itself uses these — they exist so you can poke at the
   data layer by hand before any screen is wired to it. Open the console
   (F12, or right-click then Inspect) and type `brew.help()`.
   -------------------------------------------------------------------------- */

window.brew = {

  // --- navigation ---
  go:    showScreen,
  where: () => currentScreen,

  // --- recipes ---
  listRecipes:  storage.listRecipes,
  getRecipe:    storage.getRecipe,
  addRecipe:    storage.addRecipe,
  updateRecipe: storage.updateRecipe,
  deleteRecipe: storage.deleteRecipe,

  // --- backup ---
  exportAll: storage.exportAll,
  importAll: storage.importAll,

  // --- housekeeping ---
  settings: storage.getSettings,

  /** Wipe everything, restore the four samples, redraw. */
  resetToSamples() {
    const recipes = storage.resetToSamples();
    ui.clearFilters();
    applyTextSize(storage.getSettings().textSize ?? 16);
    return recipes;
  },

  /** Redraw the Recipe Box — needed after adding a recipe from the console. */
  refresh: ui.renderRecipeBox,

  // --- the recipe shape ---
  blankRecipe:    model.blankRecipe,
  validateRecipe: model.validateRecipe,
  boilAdditions:  model.boilAdditions,
  styles:         model.STYLES,

  /** A readable table of what is stored, rather than a wall of JSON. */
  table() {
    console.table(storage.listRecipes().map((r) => ({
      name:        r.name,
      style:       r.style,
      method:      r.method,
      gallons:     r.batchGallons,
      ingredients: r.ingredients.length,
    })));
  },

  help() {
    console.log(`
Joel's Brew Barn — console commands

  brew.table()                 a tidy table of every stored recipe
  brew.listRecipes()           the full recipe objects
  brew.getRecipe('sample_ipa') just one
  brew.addRecipe({...})        store a new one
  brew.deleteRecipe(id)        remove one
  brew.resetToSamples()        wipe everything, put the four samples back

  brew.go('brewday')           jump to a screen
                               box | detail | editor | brewday | settings
`);
  },
};

console.log(
  `Joel's Brew Barn — ${storage.listRecipes().length} recipes loaded. ` +
  `Type brew.help() for the console commands.`
);
