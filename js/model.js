/* ==========================================================================
   Working Dog Brewery — model.js
   --------------------------------------------------------------------------
   What a recipe IS. The shape, the allowed values, how to check one is
   sensible, and four real recipes to start with.

   This file deliberately knows nothing about storage and nothing about
   screens. It is pure description. storage.js borrows from it; it borrows
   from nobody.
   ========================================================================== */


/* --------------------------------------------------------------------------
   The fixed lists.
   Keeping them here, once, means adding a ninth style later is a one-line
   change rather than a hunt through the filter buttons, the editor dropdown
   and the card labels.
   -------------------------------------------------------------------------- */

/** The styles, in the order the filter buttons show them. */
export const STYLES = [
  { id: 'ipa',    label: 'IPA'    },
  { id: 'lager',  label: 'Lager'  },
  { id: 'ale',    label: 'Ale'    },
  { id: 'stout',  label: 'Stout'  },
  { id: 'porter', label: 'Porter' },
  { id: 'wheat',  label: 'Wheat'  },
  { id: 'sour',   label: 'Sour'   },
  { id: 'other',  label: 'Other'  },
];

/** Extract or all-grain. This decides which brew-day steps get generated. */
export const METHODS = [
  { id: 'extract',   label: 'Extract'   },
  { id: 'all-grain', label: 'All-grain' },
];

/** What kind of thing an ingredient is. Drives how steps are written. */
export const INGREDIENT_KINDS = [
  { id: 'grain',   label: 'Grain'        },
  { id: 'extract', label: 'Malt extract' },
  { id: 'hop',     label: 'Hop'          },
  { id: 'yeast',   label: 'Yeast'        },
  { id: 'other',   label: 'Other'        },
];

/** US units only, as the brief requires. */
export const UNITS = ['lb', 'oz', 'tsp', 'tbsp', 'pkg', 'each', 'gal', 'qt'];


/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

/**
 * A short, unique-enough id for a recipe.
 * The timestamp keeps ids roughly in creation order; the random tail stops
 * two recipes made in the same millisecond from colliding.
 * @returns {string} e.g. "r_m4k2p9_f3a1"
 */
export function makeId() {
  const stamp  = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 6);
  return `r_${stamp}_${random}`;
}


/**
 * An empty recipe, with the sensible defaults already filled in.
 * The editor in Step 5 starts from this.
 * @returns {object} a new recipe
 */
export function blankRecipe() {
  return {
    id:           makeId(),
    name:         '',
    style:        'ipa',
    method:       'all-grain',
    batchGallons: 5,              // Timothy's chosen default
    mash:         { tempF: 152, minutes: 60 },
    boilMinutes:  60,
    ingredients:  [],
    fermentation: [{ stage: 'primary', days: 14, tempF: 68 }],
    notes:        '',
    customSteps:  null,           // reserved: hand-edited steps, post-V1
    createdAt:    new Date().toISOString(),
    updatedAt:    new Date().toISOString(),
  };
}


/**
 * Check a recipe is sensible before saving it.
 *
 * Returns a LIST OF PROBLEMS rather than true/false, so the editor in Step 5
 * can show the brewer every mistake at once instead of making him fix them
 * one save at a time.
 *
 * @param {object} recipe
 * @returns {string[]} empty when the recipe is fine
 */
export function validateRecipe(recipe) {
  const problems = [];

  if (!recipe || typeof recipe !== 'object') {
    return ['That is not a recipe.'];
  }

  if (!recipe.name || !recipe.name.trim()) {
    problems.push('The recipe needs a name.');
  }

  if (!STYLES.some((s) => s.id === recipe.style)) {
    problems.push(`"${recipe.style}" is not a style I know.`);
  }

  if (!METHODS.some((m) => m.id === recipe.method)) {
    problems.push(`"${recipe.method}" must be either extract or all-grain.`);
  }

  if (!(recipe.batchGallons > 0)) {
    problems.push('Batch size must be more than zero gallons.');
  }

  if (!(recipe.boilMinutes >= 0)) {
    problems.push('Boil length must be zero minutes or more.');
  }

  // All-grain needs a mash; extract must not have one.
  if (recipe.method === 'all-grain') {
    if (!recipe.mash) {
      problems.push('An all-grain recipe needs a mash temperature and time.');
    } else {
      if (!(recipe.mash.tempF > 0))   problems.push('Mash temperature is missing.');
      if (!(recipe.mash.minutes > 0)) problems.push('Mash time is missing.');
    }

    // Without grain there is nothing to mash, and the brew-day steps would
    // work out a strike water volume of zero gallons. The likely cause is
    // an ingredient left on the wrong "Kind", so say that.
    const hasGrain = Array.isArray(recipe.ingredients)
      && recipe.ingredients.some((i) => i.kind === 'grain');
    if (!hasGrain) {
      problems.push(
        'An all-grain recipe needs at least one ingredient with its Kind set '
        + 'to "Grain" — otherwise there is nothing to mash.'
      );
    }
  }

  // Extract recipes need something fermentable from a tin or a bag.
  if (recipe.method === 'extract') {
    const hasExtract = Array.isArray(recipe.ingredients)
      && recipe.ingredients.some((i) => i.kind === 'extract');
    if (!hasExtract) {
      problems.push(
        'An extract recipe needs at least one ingredient with its Kind set '
        + 'to "Malt extract".'
      );
    }
  }

  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    problems.push('The recipe needs at least one ingredient.');
  } else {
    recipe.ingredients.forEach((ing, i) => {
      const where = `Ingredient ${i + 1}`;
      if (!ing.name || !ing.name.trim()) problems.push(`${where} has no name.`);
      if (!(ing.amount > 0))             problems.push(`${where} needs an amount.`);
      if (!UNITS.includes(ing.unit))     problems.push(`${where} has an odd unit.`);

      // A boil addition cannot go in before the boil starts.
      if (ing.atMinute !== null && ing.atMinute !== undefined) {
        if (ing.atMinute < 0) {
          problems.push(`${where} cannot be added at a negative minute.`);
        } else if (ing.atMinute > recipe.boilMinutes) {
          problems.push(
            `${where} is set to go in at ${ing.atMinute} minutes, but the ` +
            `boil is only ${recipe.boilMinutes} minutes long.`
          );
        }
      }
    });
  }

  if (!Array.isArray(recipe.fermentation) || recipe.fermentation.length === 0) {
    problems.push('The recipe needs at least a primary fermentation stage.');
  }

  return problems;
}


/**
 * The boil additions, in the order they actually happen.
 *
 * `atMinute` counts DOWN: a 60-minute addition goes in at the start of a
 * 60-minute boil, a 5-minute addition near the end. So sorting largest
 * first puts them in the order Joel will add them. Step 9's alarms and
 * Step 7's step text both rely on this.
 *
 * @param {object} recipe
 * @returns {object[]} ingredients with an atMinute, earliest first
 */
export function boilAdditions(recipe) {
  return recipe.ingredients
    .filter((ing) => ing.atMinute !== null && ing.atMinute !== undefined)
    .slice()                                  // copy, so we do not reorder the recipe
    .sort((a, b) => b.atMinute - a.atMinute); // 60, 15, 5, 0
}


/**
 * Ingredients of one kind, in recipe order.
 * @param {object} recipe
 * @param {string} kind - one of INGREDIENT_KINDS
 */
export function ingredientsOfKind(recipe, kind) {
  return recipe.ingredients.filter((ing) => ing.kind === kind);
}


/**
 * "1 oz Centennial" — one ingredient as a readable phrase.
 * Used in brew-day step text so Joel never has to flip back to the recipe.
 */
export function describeIngredient(ing) {
  // 2 rather than 2.0, but 0.5 stays 0.5
  const amount = Number(ing.amount).toString();
  return `${amount} ${ing.unit} ${ing.name}`;
}


/* --------------------------------------------------------------------------
   The sample recipes
   --------------------------------------------------------------------------
   Four real, brewable recipes so there is something to test with from day
   one. Two extract, two all-grain, four styles between them.

   These are MINE, not Joel's. His own recipes live in the browser's storage
   on his device and never appear in this file or anywhere else in the repo.
   -------------------------------------------------------------------------- */

export const SAMPLE_RECIPES = [

  {
    id: 'sample_ipa',
    name: 'Barn Burner IPA',
    style: 'ipa',
    method: 'all-grain',
    batchGallons: 5,
    mash: { tempF: 152, minutes: 60 },
    boilMinutes: 60,
    ingredients: [
      { kind: 'grain', amount: 11,  unit: 'lb',  name: '2-Row Pale Malt',  atMinute: null },
      { kind: 'grain', amount: 1,   unit: 'lb',  name: 'Crystal 40L',      atMinute: null },
      { kind: 'grain', amount: 0.5, unit: 'lb',  name: 'Munich Malt',      atMinute: null },
      { kind: 'hop',   amount: 1,   unit: 'oz',  name: 'Centennial',       atMinute: 60 },
      { kind: 'hop',   amount: 1,   unit: 'oz',  name: 'Centennial',       atMinute: 15 },
      { kind: 'other', amount: 1,   unit: 'tsp', name: 'Irish Moss',       atMinute: 15 },
      { kind: 'hop',   amount: 2,   unit: 'oz',  name: 'Citra',            atMinute: 5 },
      { kind: 'hop',   amount: 2,   unit: 'oz',  name: 'Citra',            atMinute: 0 },
      { kind: 'yeast', amount: 1,   unit: 'pkg', name: 'Safale US-05',     atMinute: null },
    ],
    fermentation: [
      { stage: 'primary',   days: 7,  tempF: 68 },
      { stage: 'secondary', days: 7,  tempF: 68 },
    ],
    notes: 'House IPA. Dry hop with 2 oz Citra when moving to secondary.',
    customSteps: null,
    createdAt: '2026-11-27T12:00:00.000Z',
    updatedAt: '2026-11-27T12:00:00.000Z',
  },

  {
    id: 'sample_porter',
    name: 'Red Barn Porter',
    style: 'porter',
    method: 'extract',
    batchGallons: 5,
    mash: null,                        // extract recipes have no mash
    boilMinutes: 60,
    ingredients: [
      { kind: 'grain',   amount: 0.5, unit: 'lb',  name: 'Chocolate Malt',          atMinute: null },
      { kind: 'grain',   amount: 0.5, unit: 'lb',  name: 'Crystal 60L',             atMinute: null },
      { kind: 'extract', amount: 6.6, unit: 'lb',  name: 'Light Malt Syrup',        atMinute: 60 },
      { kind: 'extract', amount: 1,   unit: 'lb',  name: 'Dark Dry Malt Extract',   atMinute: 60 },
      { kind: 'hop',     amount: 1.5, unit: 'oz',  name: 'Fuggle',                  atMinute: 60 },
      { kind: 'hop',     amount: 0.5, unit: 'oz',  name: 'East Kent Goldings',      atMinute: 10 },
      { kind: 'yeast',   amount: 1,   unit: 'pkg', name: 'Safale S-04',             atMinute: null },
    ],
    fermentation: [
      { stage: 'primary', days: 14, tempF: 66 },
    ],
    notes: 'Steep the grains at 155F for 20 minutes before the extract goes in.',
    customSteps: null,
    createdAt: '2026-11-27T12:01:00.000Z',
    updatedAt: '2026-11-27T12:01:00.000Z',
  },

  {
    id: 'sample_stout',
    name: 'Hayloft Oatmeal Stout',
    style: 'stout',
    method: 'all-grain',
    batchGallons: 5,
    mash: { tempF: 154, minutes: 60 },
    boilMinutes: 60,
    ingredients: [
      { kind: 'grain', amount: 9,    unit: 'lb',  name: 'Maris Otter',        atMinute: null },
      { kind: 'grain', amount: 1,    unit: 'lb',  name: 'Flaked Oats',        atMinute: null },
      { kind: 'grain', amount: 0.75, unit: 'lb',  name: 'Roasted Barley',     atMinute: null },
      { kind: 'grain', amount: 0.5,  unit: 'lb',  name: 'Chocolate Malt',     atMinute: null },
      { kind: 'hop',   amount: 2,    unit: 'oz',  name: 'East Kent Goldings', atMinute: 60 },
      { kind: 'other', amount: 1,    unit: 'tsp', name: 'Irish Moss',         atMinute: 15 },
      { kind: 'yeast', amount: 1,    unit: 'pkg', name: 'Safale S-04',        atMinute: null },
    ],
    fermentation: [
      { stage: 'primary', days: 14, tempF: 66 },
    ],
    notes: 'The oats make for a thick mash. Stir well and sparge slowly.',
    customSteps: null,
    createdAt: '2026-11-27T12:02:00.000Z',
    updatedAt: '2026-11-27T12:02:00.000Z',
  },

  {
    id: 'sample_wheat',
    name: 'Kitchen Window Wheat',
    style: 'wheat',
    method: 'extract',
    batchGallons: 5,
    mash: null,
    boilMinutes: 60,
    ingredients: [
      { kind: 'extract', amount: 6,   unit: 'lb',  name: 'Wheat Liquid Malt Extract', atMinute: 60 },
      { kind: 'hop',     amount: 1,   unit: 'oz',  name: 'Hallertau',                 atMinute: 60 },
      { kind: 'hop',     amount: 0.5, unit: 'oz',  name: 'Hallertau',                 atMinute: 10 },
      { kind: 'yeast',   amount: 1,   unit: 'pkg', name: 'Safale WB-06',              atMinute: null },
    ],
    fermentation: [
      { stage: 'primary', days: 14, tempF: 68 },
    ],
    notes: 'Easy summer beer. No steeping grains, so it is a short brew day.',
    customSteps: null,
    createdAt: '2026-11-27T12:03:00.000Z',
    updatedAt: '2026-11-27T12:03:00.000Z',
  },

];
