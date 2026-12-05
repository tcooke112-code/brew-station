/* ==========================================================================
   Working Dog Brewery — steps.js
   --------------------------------------------------------------------------
   Turning a recipe into the list of things to actually do.

   This is the only part of the app that knows anything about brewing. Give
   it a recipe, get back an ordered list of steps with the recipe's own
   numbers written into the instructions, so Joel never has to flip back to
   the ingredient list mid-brew.

   It stores nothing and draws nothing: a recipe goes in, a list comes out.
   That makes it the easiest file in the project to check, because the same
   recipe always produces exactly the same steps.
   --------------------------------------------------------------------------

   ABOUT THE CALCULATED NUMBERS

   A few steps work out water volumes and temperatures. Those use the
   standard homebrewing rules of thumb, named in BREWING_RULES below:

     - mash thickness of 1.25 quarts of water per pound of grain
     - grain soaks up about 0.125 gallons per pound and keeps it
     - about 1 gallon boils away per hour
     - strike water goes in about 10°F above the target mash temperature

   They are rules of thumb, not laws, and every step that uses one says
   "about" and shows its working. Joel's kettle and his barn will differ.
   When `customSteps` arrives after version 1, he will be able to overwrite
   any step that does not match how he actually brews.
   ========================================================================== */

export const BREWING_RULES = {
  mashQuartsPerPound:      1.25,
  grainAbsorptionGallons:  0.125,
  boilOffGallonsPerHour:   1.0,
  strikeTempAboveMashF:    10,
  spargeTempF:             170,
  steepTempF:              155,
  steepMinutes:            20,
};


/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */

/** 3.25 -> "3.25", 3.0 -> "3", so steps read like a person wrote them. */
function tidy(n) {
  return Number(n.toFixed(2)).toString();
}

/** "1 oz Centennial" */
function describe(ing) {
  return `${Number(ing.amount)} ${ing.unit} ${ing.name}`;
}

/** A readable list: "A", "A and B", "A, B and C". */
function andList(items) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const of = (recipe, kind) => recipe.ingredients.filter((i) => i.kind === kind);

/** Total weight in pounds of one kind of ingredient. */
function poundsOf(recipe, kind) {
  return of(recipe, kind)
    .filter((i) => i.unit === 'lb')
    .reduce((sum, i) => sum + Number(i.amount), 0);
}


/* --------------------------------------------------------------------------
   The water sums, for all-grain
   -------------------------------------------------------------------------- */

/**
 * Work out the strike and sparge water for an all-grain batch.
 * @returns {{grainLb, strikeGal, strikeTempF, spargeGal, preBoilGal}}
 */
export function waterPlan(recipe) {
  const grainLb = poundsOf(recipe, 'grain');

  // Strike water: the mash thickness rule, quarts converted to gallons.
  const strikeGal = (grainLb * BREWING_RULES.mashQuartsPerPound) / 4;

  // What comes back out of the mash tun: what went in, less what the
  // grain keeps hold of.
  const absorbedGal = grainLb * BREWING_RULES.grainAbsorptionGallons;
  const fromMashGal = Math.max(0, strikeGal - absorbedGal);

  // What has to be in the kettle at the start of the boil: the finished
  // batch plus whatever boils away.
  const boilOffGal  = (recipe.boilMinutes / 60) * BREWING_RULES.boilOffGallonsPerHour;
  const preBoilGal  = recipe.batchGallons + boilOffGal;

  // The sparge makes up the difference.
  const spargeGal = Math.max(0, preBoilGal - fromMashGal);

  return {
    grainLb,
    strikeGal,
    strikeTempF: (recipe.mash?.tempF ?? 152) + BREWING_RULES.strikeTempAboveMashF,
    spargeGal,
    preBoilGal,
  };
}


/* --------------------------------------------------------------------------
   One step
   -------------------------------------------------------------------------- */

/**
 * @typedef {object} Step
 * @property {string}  key          - a stable name, handy when testing
 * @property {string}  title        - the big yellow line on the screen
 * @property {string}  detail       - a sentence or two underneath
 * @property {?number} targetTempF  - shown in its own box when present
 * @property {?number} timerMinutes - the step gets a timer when present
 * @property {object[]} additions   - things to add part way through a timer
 */

function step(key, title, detail, extras = {}) {
  return {
    key,
    title,
    detail,
    targetTempF:  extras.targetTempF  ?? null,
    timerMinutes: extras.timerMinutes ?? null,
    additions:    extras.additions    ?? [],
  };
}


/* --------------------------------------------------------------------------
   The boil, which is the one complicated step
   -------------------------------------------------------------------------- */

/**
 * Things added DURING the boil, soonest first.
 *
 * Anything at minute 0 is left out on purpose. Minute 0 is the moment the
 * heat goes off, which is the flameout step's job — an alarm there would
 * fight with the boil timer's own "finished" alarm for attention at
 * exactly the same second.
 */
export function boilAdditionsFor(recipe) {
  return recipe.ingredients
    .filter((i) => i.atMinute !== null && i.atMinute !== undefined && i.atMinute > 0)
    .slice()
    .sort((a, b) => b.atMinute - a.atMinute)
    .map((i) => ({
      atMinute: i.atMinute,
      text:     `Add ${describe(i)}`,
      name:     i.name,
      amount:   i.amount,
      unit:     i.unit,
    }));
}

/** Things added at flameout — minute 0. */
export function flameoutAdditions(recipe) {
  return recipe.ingredients.filter((i) => i.atMinute === 0);
}


function boilStep(recipe) {
  const additions = boilAdditionsFor(recipe);

  // The first addition usually goes in as the boil starts, so say so here
  // rather than letting the alarm be the first he hears of it.
  const first = additions.find((a) => a.atMinute === recipe.boilMinutes);

  const lines = [
    `Start the timer once it is at a proper rolling boil, not before.`,
  ];

  if (first) {
    lines.push(`${first.text} now.`);
  }

  if (additions.length) {
    lines.push(
      additions.length === 1
        ? 'The timer will sound for the addition.'
        : `The timer will sound for each of the ${additions.length} additions.`
    );
  }

  lines.push('Watch for a boil-over in the first few minutes.');

  return step('boil', `Boil — ${recipe.boilMinutes} minutes`, lines.join(' '), {
    timerMinutes: recipe.boilMinutes,
    additions,
  });
}


/* --------------------------------------------------------------------------
   The opening steps, which are where the two recipe types differ
   -------------------------------------------------------------------------- */

function allGrainOpening(recipe) {
  const water = waterPlan(recipe);
  const grains = of(recipe, 'grain');

  const steps = [];

  // An all-grain recipe with no grain on it cannot have its water worked
  // out — the sums would come to "heat 0 gallons". Validation now refuses
  // to save such a recipe, but one could already be stored from before
  // that rule existed, so say plainly what is wrong rather than printing
  // a confident zero.
  if (grains.length === 0) {
    steps.push(step(
      'no-grain',
      'This recipe has no grain listed',
      'It is marked all-grain, but no ingredient has its Kind set to "Grain", '
      + 'so the strike and sparge water cannot be worked out. Go back and edit '
      + 'the recipe, then start brew day again.',
    ));
    return steps;
  }

  steps.push(step(
    'strike-water',
    `Heat ${tidy(water.strikeGal)} gallons of strike water`,
    `Bring it to ${water.strikeTempF}°F — about ${BREWING_RULES.strikeTempAboveMashF}°F `
    + `above the ${recipe.mash.tempF}°F mash, because the cold grain will pull it down. `
    + `That is ${BREWING_RULES.mashQuartsPerPound} quarts per pound for `
    + `${tidy(water.grainLb)} lb of grain.`,
    { targetTempF: water.strikeTempF }
  ));

  steps.push(step(
    'mash-in',
    'Mash in',
    `Stir in ${andList(grains.map(describe))} a little at a time so it does not `
    + `clump. Check for dough balls, then close the lid.`,
  ));

  steps.push(step(
    'mash-rest',
    `Mash rest — ${recipe.mash.minutes} minutes`,
    `Hold at ${recipe.mash.tempF}°F. Check the temperature once or twice and `
    + `stir gently if it has drifted.`,
    { targetTempF: recipe.mash.tempF, timerMinutes: recipe.mash.minutes }
  ));

  steps.push(step(
    'sparge-water',
    `Heat ${tidy(water.spargeGal)} gallons of sparge water`,
    `Bring it to ${BREWING_RULES.spargeTempF}°F. This rinses the sugar out of the grain.`,
    { targetTempF: BREWING_RULES.spargeTempF }
  ));

  steps.push(step(
    'sparge',
    'Sparge and collect the wort',
    `Run off slowly and rinse the grain. You are aiming for about `
    + `${tidy(water.preBoilGal)} gallons in the kettle — ${recipe.batchGallons} `
    + `gallons of beer plus roughly a gallon an hour that will boil away.`,
  ));

  steps.push(step(
    'bring-to-boil',
    'Bring the wort to a boil',
    'Keep an eye on it as it comes up. This is where boil-overs happen.',
  ));

  return steps;
}


function extractOpening(recipe) {
  const steps = [];
  const grains  = of(recipe, 'grain');
  const extract = of(recipe, 'extract');

  // Partial boil: heat roughly half the batch, never less than 2.5 gallons.
  const startGal = Math.max(2.5, recipe.batchGallons / 2);

  steps.push(step(
    'heat-water',
    `Heat ${tidy(startGal)} gallons of water`,
    grains.length
      ? `Bring it to ${BREWING_RULES.steepTempF}°F for steeping — not boiling. `
        + `Too hot draws harsh tannins out of the grain.`
      : `Bring it up ready for the extract.`,
    { targetTempF: grains.length ? BREWING_RULES.steepTempF : null }
  ));

  if (grains.length) {
    steps.push(step(
      'steep',
      `Steep the grains — ${BREWING_RULES.steepMinutes} minutes`,
      `Put ${andList(grains.map(describe))} in a grain bag and hold at around `
      + `${BREWING_RULES.steepTempF}°F.`,
      { targetTempF: BREWING_RULES.steepTempF, timerMinutes: BREWING_RULES.steepMinutes }
    ));

    steps.push(step(
      'remove-grains',
      'Lift out the grain bag',
      'Let it drip, but do not squeeze it — squeezing presses out tannins.',
    ));
  }

  if (extract.length) {
    steps.push(step(
      'add-extract',
      'Take the pot off the heat and stir in the extract',
      `Off the heat, or it will scorch on the bottom. Stir in `
      + `${andList(extract.map(describe))} until not a trace is left undissolved.`,
    ));
  }

  steps.push(step(
    'bring-to-boil',
    'Return to the heat and bring to a boil',
    'Stir as it comes up. Extract wort catches and boils over easily.',
  ));

  return steps;
}


/* --------------------------------------------------------------------------
   The closing steps, which both types share
   -------------------------------------------------------------------------- */

function closingSteps(recipe) {
  const steps = [];
  const primary   = recipe.fermentation[0];
  const pitchTemp = primary?.tempF ?? 68;
  const yeasts    = of(recipe, 'yeast');
  const lateHops  = flameoutAdditions(recipe);

  steps.push(step(
    'flameout',
    'Heat off',
    lateHops.length
      ? `Kill the heat, then stir in ${andList(lateHops.map(describe))}.`
      : 'Kill the heat and get ready to chill.',
  ));

  steps.push(step(
    'chill',
    `Chill to ${pitchTemp}°F`,
    `Get it down fast — the quicker it cools, the clearer the beer and the `
    + `less chance anything unwanted takes hold. Keep the lid on from here on.`,
    { targetTempF: pitchTemp }
  ));

  steps.push(step(
    'transfer',
    'Transfer to the fermenter',
    `Leave the sludge behind in the kettle. Everything the wort touches from `
    + `now on must be sanitised.`,
  ));

  steps.push(step(
    'top-up',
    `Top up to ${recipe.batchGallons} gallons`,
    `Add cool clean water if you are short. Then give it a good splash or stir `
    + `— the yeast needs oxygen now, and this is the only time it should get any.`,
  ));

  steps.push(step(
    'pitch',
    yeasts.length ? `Pitch the yeast — ${andList(yeasts.map(describe))}` : 'Pitch the yeast',
    `Check it is at ${pitchTemp}°F first. Yeast pitched into wort that is too `
    + `warm makes off flavours you cannot get rid of later.`,
    { targetTempF: pitchTemp }
  ));

  steps.push(step(
    'seal',
    `Seal it up and set it at ${pitchTemp}°F`,
    `Fit the lid and airlock. Label the fermenter with the beer and today's date.`,
    { targetTempF: pitchTemp }
  ));

  steps.push(step(
    'clean',
    'Clean up',
    'Rinse everything now while it is still wet. It is ten times the work tomorrow.',
  ));

  const plan = recipe.fermentation
    .map((s) => `${s.stage} for ${s.days} days at ${s.tempF}°F`)
    .join(', then ');

  steps.push(step(
    'plan',
    'What happens next',
    `The plan for this beer: ${plan}.`
    + (recipe.notes ? ` Your notes: ${recipe.notes}` : ''),
  ));

  steps.push(step(
    'done',
    'Brew day complete',
    `${recipe.name} is in the fermenter. Well done.`,
  ));

  return steps;
}


/* ==========================================================================
   THE ONE FUNCTION EVERYTHING ELSE CALLS
   ========================================================================== */

/**
 * Build the brew-day steps for a recipe.
 *
 * @param {object} recipe
 * @returns {Step[]}
 */
export function buildSteps(recipe) {
  if (!recipe) return [];

  // Reserved for after version 1: a hand-edited step list wins over the
  // generated one. Nothing writes customSteps yet, but honouring it here
  // means adding that feature later changes nothing in this file.
  if (Array.isArray(recipe.customSteps) && recipe.customSteps.length) {
    return structuredClone(recipe.customSteps);
  }

  const opening = recipe.method === 'all-grain' && recipe.mash
    ? allGrainOpening(recipe)
    : extractOpening(recipe);

  return [
    step(
      'setup',
      'Gather everything and sanitise',
      `Making ${recipe.name} — ${recipe.batchGallons} gallons. Get the kettle, `
      + `the fermenter, the airlock and the thermometer out now, and sanitise `
      + `anything the cooled wort will touch.`,
    ),
    ...opening,
    boilStep(recipe),
    ...closingSteps(recipe),
  ];
}
