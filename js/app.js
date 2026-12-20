/* ==========================================================================
   Working Dog Brewery — app.js
   --------------------------------------------------------------------------
   This file's one job is NAVIGATION: deciding which of the seven screens is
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
import * as brewday from './brewday.js';
import * as timer   from './timer.js';
import * as backup  from './backup.js';
import * as library from './library.js';

/* The seven screens, by the short name used in the HTML's data-go="..." */
const SCREENS = {
  box:      'screen-box',
  detail:   'screen-detail',
  editor:   'screen-editor',
  brewday:  'screen-brewday',
  settings: 'screen-settings',
  library:  'screen-library',
  libitem:  'screen-libitem',
};

/* Remembering where we came from, so Cancel and Back can return there
   instead of always dumping you on the home screen. */
let previousScreen = 'box';
let currentScreen  = 'box';


/**
 * Show one screen and hide the other six.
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

    // A library card carries a library id, which is a different set of ids
    // from Joel's own and belongs to a different screen.
    if (navButton.dataset.libId) library.setSelectedLibraryRecipe(navButton.dataset.libId);

    // Opening the editor always starts it fresh. Step 6 adds the other
    // way in, where Edit hands it an existing recipe to start from.
    if (navButton.dataset.go === 'editor') ui.renderEditor(null);

    // The library is a 2 MB file, so it is fetched the first time it is
    // asked for rather than at launch. openLibrary() draws the screen
    // either way, and says "fetching" while it waits.
    if (navButton.dataset.go === 'library') library.openLibrary();

    showScreen(navButton.dataset.go);
    return;
  }

  // --- The library's style chips. Checked first: they look like the Recipe
  // Box's chips and carry the same class, so the test below would catch
  // them too and filter the wrong screen. ---
  const libChip = event.target.closest('[data-lib-filter]');
  if (libChip) {
    library.setLibraryStyle(libChip.dataset.libFilter);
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

  // --- The library's own list buttons ---
  if (event.target.closest('#lib-more'))  { library.showMore();             return; }
  if (event.target.closest('#lib-clear')) { library.clearLibraryFilters();  return; }
  if (event.target.closest('#lib-retry')) { library.openLibrary();          return; }

  // --- The resume banner ---
  if (event.target.closest('#resume-brewday')) {
    const saved = brewday.savedBrewDay();
    if (saved) beginBrewDay(saved.recipe, saved.stepIndex, saved.startedAt);
    return;
  }

  if (event.target.closest('#discard-brewday')) {
    discardBrewDay();
    return;
  }

  // --- Editor: extract / all-grain. Changing this shows or hides the
  // mash fields, so it cannot be left to the generic toggle below. ---
  const methodOption = event.target.closest('#method-toggle [data-method]');
  if (methodOption) {
    ui.setEditorMethod(methodOption.dataset.method);

    // Keep the problem list honest. Switching Type can make an old error
    // untrue — "needs at least one Grain ingredient" is not a complaint
    // about an extract recipe — and a stale error left on screen is worse
    // than none. Re-checked only when the list is already showing, so a
    // form nobody has tried to save yet does not sprout complaints on its
    // own.
    const problems = document.getElementById('editor-problems');
    if (problems && !problems.hidden) {
      ui.showEditorProblems(model.validateRecipe(ui.readEditor()));
    }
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
applyTextSize(storage.getSettings().textSize ?? storage.DEFAULT_TEXT_SIZE);


/* --------------------------------------------------------------------------
   The placeholders that fit
   --------------------------------------------------------------------------
   "Search recipes by name" runs off the end of a phone-width search box
   and reads as "Search recipes by na…", which tells him nothing. On
   narrow screens the short forms say the same thing in fewer letters;
   the wide ones keep the fuller wording. One listener, because rotating
   a tablet or dragging a window across the breakpoint should re-fit them
   too.
   -------------------------------------------------------------------------- */

const narrowScreen = window.matchMedia('(max-width: 40rem)');

function fitPlaceholders() {
  const short = narrowScreen.matches;

  const box = document.getElementById('search');
  const lib = document.getElementById('lib-search');

  if (box) box.placeholder = short ? 'Search by name' : 'Search recipes by name';
  if (lib) {
    lib.placeholder = short
      ? 'Search by flavour'
      : 'Search by flavour, hop or name';
  }
}

narrowScreen.addEventListener('change', fitPlaceholders);
fitPlaceholders();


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
  // Deleting the recipe also removed any brew day saved against it.
  refreshResumeBanner();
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
   Taking a recipe out of the library
   --------------------------------------------------------------------------
   The one place the library writes anything. What it writes is a COPY, with
   its own id: from here on it is Joel's recipe, editable and deletable like
   any other, and the library's original is untouched.

   He lands on his own copy rather than back in the library, because the
   next thing he wants is almost certainly to read it or brew it — and
   because seeing it in his own recipe box is the proof it worked.
   -------------------------------------------------------------------------- */

document.getElementById('lib-add').addEventListener('click', async () => {
  const source = library.getSelectedLibraryRecipe();
  if (!source) return;

  // Adding a second copy of the same beer is probably a mistake — he has
  // been here before and forgotten — but it is his call, not ours.
  const clash = storage.recipeNamesHeld().has(source.name.trim().toLowerCase());
  if (clash) {
    const sure = await ui.askConfirm({
      title: `You already have a "${source.name}"`,
      body:  'Adding this makes a second copy with the same name. Your '
           + 'existing one is not touched or changed.',
      confirmLabel: 'Add it anyway',
      cancelLabel:  'Never mind',
    });
    if (!sure) return;
  }

  const copy = storage.copyLibraryRecipe(source.id);
  if (!copy) return;

  ui.renderRecipeBox();
  ui.setSelectedRecipe(copy.id);
  showScreen('detail');

  // The copy landed in the recipe box; say so, rather than leaving him
  // to look for it and wonder whether the tap worked.
  ui.showToast('Added to my recipes.');
});


/* --- Share a recipe as a link ----------------------------------------------
   The payload is the recipe definition only: brew-day steps are generated
   when a brew day starts, so there is nothing stale to carry, and the
   recipient's copy gets its own id. Nothing about the sender's box is
   touched — the link carries the recipe, not the box. */
document.getElementById('share-recipe').addEventListener('click', async () => {
  const recipe = ui.getSelectedRecipe();
  if (!recipe) return;
  const { id, createdAt, updatedAt, ...definition } = recipe;
  const payload = model.encodeShare(definition);
  const url = location.origin + location.pathname + '#share=' + payload;
  if (url.length > 6000) {
    ui.showToast('This recipe is too big to share as a link — use Export/Import instead.');
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    ui.showToast('Link copied — send it to anyone.');
  } catch {
    // Clipboard blocked (permission, old browser): hand over the link to
    // copy by hand rather than failing silently.
    window.prompt('Copy this link:', url);
  }
});


/* --- Receiving a shared recipe ---------------------------------------------
   A link lands as #share=<payload>: validate it, ask before touching the
   box, and never leave the hash in the URL afterwards. Garbage gets one
   honest toast and a cleaned URL — never a crash. */
async function handleShareHash() {
  const match = location.hash.match(/^#share=(.+)$/);
  if (!match) return;
  const cleanHash = () => history.replaceState(null, '', location.pathname + location.search);

  let definition;
  try {
    definition = model.decodeShare(match[1]);
  } catch {
    cleanHash();
    ui.showToast('That share link looks broken.');
    return;
  }
  const sane = definition
    && typeof definition.name === 'string' && definition.name.trim()
    && Array.isArray(definition.ingredients) && definition.ingredients.length > 0;
  if (!sane) {
    cleanHash();
    ui.showToast('That share link looks broken.');
    return;
  }
  cleanHash();

  const answer = await ui.askChoice({
    title: `"${definition.name}" was shared with you`,
    body: 'Add it to your recipe box? It becomes your own copy — the '
        + 'sender\u2019s recipes are not touched.',
    choices: [
      { id: 'add', label: 'Add it', kind: 'big' },
      { id: 'no', label: 'Leave it', kind: 'quiet' },
    ],
  });
  if (answer !== 'add') return;

  const added = storage.addRecipe({ ...definition, id: model.makeId() });
  ui.renderRecipeBox();
  ui.setSelectedRecipe(added.id);
  showScreen('detail');
  ui.showToast('Added to my recipes.');
}
window.addEventListener('hashchange', handleShareHash);
handleShareHash();


/* --------------------------------------------------------------------------
   Search
   --------------------------------------------------------------------------
   The `input` event fires on every keystroke, so the list narrows as Joel
   types rather than making him press Enter.
   -------------------------------------------------------------------------- */

document.getElementById('search').addEventListener('input', (event) => {
  ui.setSearch(event.target.value);
});


/* The library's search is the same idea over a much bigger pile, and the
   same every-keystroke treatment. It stays quick because the matching runs
   against text prepared once when the library loaded, and only a screenful
   of results is ever drawn. */
document.getElementById('lib-search').addEventListener('input', (event) => {
  library.setLibrarySearch(event.target.value);
});


/* --------------------------------------------------------------------------
   First paint
   -------------------------------------------------------------------------- */

ui.renderFilters();
ui.renderRecipeBox();

// If a brew day was left part way through — the lid closed, the battery
// died, Safari threw the page away — offer to pick it up.
refreshResumeBanner();

updateSoundStatus();


/* --------------------------------------------------------------------------
   Offline
   --------------------------------------------------------------------------
   Hand the service worker to the browser. From its second visit onwards
   the app opens from the device rather than the network, so the barn Wi-Fi
   being down stops mattering.

   Registered last, and wrapped so a failure cannot stop anything else:
   an app that works online but failed to go offline is far better than one
   that refuses to start.
   -------------------------------------------------------------------------- */

if ('serviceWorker' in navigator) {
  // After the page has finished loading, so it never competes with the
  // app's own files for the connection.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js')
      .then((registration) => {
        console.log('Offline support ready.', registration.scope);
      })
      .catch((err) => {
        console.warn('Offline support could not be set up:', err.message);
      });
  });
}


/* --------------------------------------------------------------------------
   Brew day
   -------------------------------------------------------------------------- */

/** Draw the resume banner to match whatever is saved. */
function refreshResumeBanner() {
  ui.renderResumeBanner(brewday.savedBrewDay());
}


/** Open brew day for a recipe, warning first if another is unfinished. */
async function beginBrewDay(recipe, startAt = 0, startedAt = null) {
  const saved = brewday.savedBrewDay();

  // Starting a second brew day would silently throw away the first one's
  // place, so ask. Two fermenters means two brew days is a real thing he
  // might try.
  if (saved && saved.recipe.id !== recipe.id && startAt === 0) {
    const sure = await ui.askConfirm({
      title: 'Another brew day is unfinished',
      body:  `${saved.recipe.name} is still at step ${saved.stepIndex + 1} of `
           + `${saved.total}. Starting ${recipe.name} will forget that place.`,
      confirmLabel: `Start ${recipe.name}`,
      cancelLabel:  'Keep the old one',
    });
    if (!sure) return;
  }

  brewday.startBrewDay(recipe, startAt, startedAt);
  showScreen('brewday');
}


/** Throw away a saved brew day, after asking. */
async function discardBrewDay() {
  const saved = brewday.savedBrewDay();
  if (!saved) return;

  const sure = await ui.askConfirm({
    title: `Discard the brew day for "${saved.recipe.name}"?`,
    body:  `It is at step ${saved.stepIndex + 1} of ${saved.total}. `
         + `The recipe is kept; only your place in it is forgotten.`,
    confirmLabel: 'Discard it',
    cancelLabel:  'Keep it',
  });
  if (!sure) return;

  brewday.finishBrewDay();
  refreshResumeBanner();
}


document.getElementById('start-brewday').addEventListener('click', () => {
  const recipe = ui.getSelectedRecipe();
  if (!recipe) return;

  // A brew day on THIS recipe is already part way through and the button
  // says RESUME (ui.js sets the label): pick the session up where it was
  // left — step, started-at time, running timer and all — instead of
  // starting a new one at step one. Starting over is still there, on
  // Discard in the home screen's banner, but it is never the silent
  // default.
  const saved = brewday.savedBrewDay();
  if (saved && saved.recipe.id === recipe.id) {
    beginBrewDay(recipe, saved.stepIndex, saved.startedAt);
    return;
  }

  beginBrewDay(recipe);
});


document.getElementById('bd-next').addEventListener('click', async () => {
  if (!brewday.onLastStep()) {
    brewday.nextStep();
    return;
  }

  // FINISH on the last step. Confirm, because it clears his place and
  // there is no undo.
  const sure = await ui.askConfirm({
    title: 'Finished brewing?',
    body:  'This closes the brew day and forgets your place in it.',
    confirmLabel: 'Yes, all done',
    cancelLabel:  'Not yet',
  });
  if (!sure) return;

  brewday.finishBrewDay();
  refreshResumeBanner();
  showScreen('box');
});


document.getElementById('bd-back').addEventListener('click', () => {
  brewday.prevStep();
});


/* --------------------------------------------------------------------------
   Timer controls
   --------------------------------------------------------------------------
   Starting a timer is a tap, which is exactly the moment browsers allow
   sound to be switched on. So we take it — otherwise his first alarm
   would be silent and he would have no idea why.
   -------------------------------------------------------------------------- */

document.getElementById('timer-start').addEventListener('click', async () => {
  await timer.armSound();
  updateSoundStatus();
  brewday.startTimer();
});

document.getElementById('timer-pause').addEventListener('click', () => {
  brewday.pauseTimer();
});

document.getElementById('timer-reset').addEventListener('click', async () => {
  const state = brewday.currentTimer();

  // Reset wipes the clock back to the full length with no undo, so ask
  // first — but only when there is something to lose. A fresh, untouched
  // timer has nothing to protect and resets quietly, as it always did.
  // A paused timer part way through counts too: the time it has already
  // run is gone the same way.
  const hasProgress = state !== null && (
    timer.isRunning(state)
    || (timer.isPaused(state) && state.remainingMs !== null
        && state.remainingMs < state.totalMs)
  );

  if (hasProgress) {
    const sure = await ui.askConfirm({
      title: 'Reset the timer?',
      body: 'It goes back to the full length, and the time already '
          + 'counted is lost.',
      confirmLabel: 'Reset it',
      cancelLabel: 'Keep it',
    });
    if (!sure) return;
  }

  brewday.resetTimer();
});

document.getElementById('bd-alert-ok').addEventListener('click', () => {
  brewday.acknowledgeAlert();
});


/* --------------------------------------------------------------------------
   Sound
   -------------------------------------------------------------------------- */

function updateSoundStatus() {
  const status = document.getElementById('sound-status');
  if (!status) return;

  status.textContent = timer.soundIsArmed()
    ? 'Sound is on. Tap again any time to check the volume.'
    : 'Sound is not switched on yet. Tap the button above to switch it on '
      + 'and check the volume.';
}

/* --------------------------------------------------------------------------
   Backup: export and import
   -------------------------------------------------------------------------- */

function setBackupStatus(message) {
  const status = document.getElementById('backup-status');
  if (status) status.textContent = message;
}


document.getElementById('export-recipes').addEventListener('click', () => {
  const { filename, count } = backup.exportToFile();
  setBackupStatus(
    `Saved ${count === 1 ? '1 recipe' : count + ' recipes'} to ${filename}. `
    + `Keep it somewhere other than this device — that is the point of it.`
  );
});


/* The visible button opens the hidden file input. */
document.getElementById('import-recipes').addEventListener('click', () => {
  document.getElementById('import-file').click();
});


document.getElementById('import-file').addEventListener('change', async (event) => {
  const input = event.target;
  const file  = input.files?.[0];

  // Clear it straight away, so choosing the SAME file twice in a row still
  // counts as a change and fires this again.
  input.value = '';

  if (!file) return;

  const read = await backup.readBackupFile(file);
  if (!read.ok) {
    setBackupStatus(read.error);
    return;
  }

  const incoming = read.data.recipes.length;
  const here     = storage.listRecipes().length;

  // Merge or replace is a real decision with different consequences, so
  // it is asked plainly rather than guessed at.
  const mode = await ui.askChoice({
    title: `Import ${incoming === 1 ? '1 recipe' : incoming + ' recipes'}?`,
    body:  `"${file.name}" holds ${incoming} `
         + `${incoming === 1 ? 'recipe' : 'recipes'}. You have ${here} here now. `
         + `Adding keeps what you have; replacing throws it away first.`,
    // Order matters: the recommended answer leads, the destructive one
    // follows, and the safe way out is last — which is also where
    // askChoice puts the focus and what Escape counts as.
    choices: [
      { id: 'merge',   label: 'Add to mine',        kind: 'big'    },
      { id: 'replace', label: 'Replace everything', kind: 'danger' },
      { id: 'cancel',  label: 'Cancel',             kind: 'quiet'  },
    ],
  });

  if (mode !== 'merge' && mode !== 'replace') return;

  const result = storage.importAll(read.data, mode);

  ui.renderRecipeBox();
  refreshResumeBanner();
  setBackupStatus(backup.describeImport(result, mode));
});


document.getElementById('test-alarm').addEventListener('click', async () => {
  const ok = await timer.armSound();

  if (ok) {
    timer.playAlarm('test');
    storage.updateSettings({ soundEnabled: true });
  }

  updateSoundStatus();
});


/* Exit keeps his place, so Resume still works. The brew day is not over
   just because he went to look something up. */
document.getElementById('bd-exit').addEventListener('click', () => {
  const recipe = brewday.currentRecipe();
  brewday.exitBrewDay();
  refreshResumeBanner();

  // Exit used to give no word at all on whether the place was kept. A
  // moment's "saved" says it did, without demanding an answer.
  ui.showToast('Progress saved.');

  if (recipe) {
    ui.setSelectedRecipe(recipe.id);
    showScreen('detail');
  } else {
    showScreen('box');
  }
});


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
    applyTextSize(storage.getSettings().textSize ?? storage.DEFAULT_TEXT_SIZE);
    return recipes;
  },

  /** Redraw the Recipe Box — needed after adding a recipe from the console. */
  refresh: ui.renderRecipeBox,

  /* --- The starter library --- */
  library: {
    /** Fetch it if it is not already here. Resolves to a count. */
    load: storage.loadLibrary,

    /** Every library recipe. 1,200 of them, so expect a long list. */
    list: storage.listLibrary,

    /** One by its id, e.g. brew.library.get('lib_ipa_1a2b3c4d'). */
    get: storage.getLibraryRecipe,

    /** Copy one into the recipe box, as the Add button does. */
    copy: storage.copyLibraryRecipe,

    /** Where the recipes came from, and on what terms. */
    sources: storage.getLibrarySources,
  },

  /* --- Offline support, for when it gets in the way while building ---
     The service worker's job is to serve saved copies of the app's files.
     That is exactly right in the barn and exactly wrong while you are
     editing those files: you change something, reload, and see the old
     app with nothing explaining why.

     If that happens, run brew.offline.refresh() in this console. */
  offline: {

    /** Is offline support switched on, and what is stored? */
    async status() {
      if (!('serviceWorker' in navigator)) return 'This browser has no offline support.';
      const regs  = await navigator.serviceWorker.getRegistrations();
      const names = await caches.keys();
      return {
        installed: regs.length > 0,
        caches: names,
        controllingThisPage: Boolean(navigator.serviceWorker.controller),
      };
    },

    /** Throw away every saved copy and reload with the real files. */
    async refresh() {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
      console.log('Saved copies cleared. Reloading...');
      location.reload();
    },
  },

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
Working Dog Brewery — console commands

  brew.table()                 a tidy table of every stored recipe
  brew.listRecipes()           the full recipe objects
  brew.getRecipe('sample_ipa') just one
  brew.addRecipe({...})        store a new one
  brew.deleteRecipe(id)        remove one
  brew.resetToSamples()        wipe everything, put the four samples back

  brew.go('brewday')           jump to a screen
                               box | detail | editor | brewday | settings
                               library | libitem

  brew.library.load()          fetch the 1,200-recipe starter library
  brew.library.list()          every library recipe, once loaded
  brew.library.copy(id)        copy one into the recipe box
  brew.library.sources()       where they came from, and on what terms

  brew.offline.status()        is offline support on, and what is saved
  brew.offline.refresh()       clear the saved copies and reload
                               (use this if an edit does not show up)
`);
  },
};

console.log(
  `Working Dog Brewery — ${storage.listRecipes().length} recipes loaded. ` +
  `Type brew.help() for the console commands.`
);
