/* ==========================================================================
   Working Dog Brewery — brewday.js
   --------------------------------------------------------------------------
   The screen Joel actually uses, with wet hands, one step at a time.

   WHAT "RESUME" REALLY MEANS

   A brew day lasts five or six hours. In that time the iPad will sleep, the
   app will be closed by accident, the battery may die, and Safari may throw
   the page away to free memory. None of that is unusual, and all of it
   happens while there is boiling liquid in the room.

   So the position is written to storage on EVERY move. Not on exit — there
   may not be an exit. The rule is that at any instant, what is stored is
   where he is, and the worst case is losing the step he was halfway through
   pressing Next on.

   What gets stored is the recipe's id and the step NUMBER, never the step
   text. If the recipe is edited between sessions, the steps regenerate from
   the current recipe, which is what he would want.
   ========================================================================== */

import * as storage from './storage.js';
import { buildSteps } from './steps.js';
import * as timer from './timer.js';


/* The brew day in progress, held in memory while the app is open. */
let recipe = null;
let steps  = [];
let index  = 0;

/* The timer on the step currently showing, or null when it has none. */
let timerState = null;

/* True when a timer saved against this step could not be picked back up
   and a fresh one was made in its place. Said out loud on the screen —
   a silent reset costs him the time already counted. Set in
   loadTimerForStep, drawn in render(). */
let timerResetNotice = false;

/* The handle for the repeating redraw, so it can be stopped. */
let ticking = null;

/* Additions showing in the yellow banner, waiting to be acknowledged. */
let alerting = [];


/* --------------------------------------------------------------------------
   Starting, leaving and finishing
   -------------------------------------------------------------------------- */

/**
 * Begin a brew day, or pick one up part way through.
 *
 * @param {object} recipeToBrew
 * @param {number} [startAt] - which step, for resuming
 * @param {string} [startedAt] - when the brew day began, for resuming
 */
export function startBrewDay(recipeToBrew, startAt = 0, startedAt = null) {
  const previous = storage.getBrewDay();

  // Switching to a different recipe means the old timers belong to a brew
  // day that is over. Clear them, or a stale "running" timer from last
  // week's batch would appear on this one.
  if (previous && previous.recipeId !== recipeToBrew.id) {
    storage.clearBrewDay();
  }

  recipe = recipeToBrew;
  steps  = buildSteps(recipe);

  // Clamp, in case the recipe was edited to have fewer steps since he
  // stopped. Landing on step 20 of 14 would be a blank screen mid-brew.
  index = Math.max(0, Math.min(startAt, steps.length - 1));

  // Pick the timer back up before saving, so resuming onto a running
  // timer does not overwrite it with a fresh one.
  loadTimerForStep(storage.getBrewDay());

  save(startedAt ?? new Date().toISOString());
  render();

  // Stop the screen sleeping through an hour-long mash rest.
  keepScreenAwake();
}


/** Leave the brew day but keep his place, so Resume still works. */
export function exitBrewDay() {
  // Leave the saved timer alone — it is still running in the sense that
  // matters, because its end time is a fixed moment. Only stop this
  // session's redraw loop and silence anything still beeping.
  stopTicking();
  timer.stopAlarm();
  letScreenSleep();

  recipe = null;
  steps  = [];
  index  = 0;
  timerState = null;
  timerResetNotice = false;
  alerting = [];
}


/** Finish for good: forget the saved position. */
export function finishBrewDay() {
  storage.clearBrewDay();
  exitBrewDay();
}


/** What was left part way through, or null. */
export function savedBrewDay() {
  const saved = storage.getBrewDay();
  if (!saved) return null;

  const savedRecipe = storage.getRecipe(saved.recipeId);

  // The recipe was deleted while a brew day on it was saved. Nothing can
  // be resumed, so clear it rather than offering a broken Resume.
  if (!savedRecipe) {
    storage.clearBrewDay();
    return null;
  }

  const total = buildSteps(savedRecipe).length;

  return {
    recipe:    savedRecipe,
    stepIndex: Math.min(saved.stepIndex ?? 0, total - 1),
    total,
    startedAt: saved.startedAt,
  };
}


/** True while a brew day is open on screen. */
export function isBrewing() {
  return recipe !== null;
}

/** The recipe being brewed, or null. */
export function currentRecipe() {
  return recipe;
}

/** The step showing right now, or null. Step 9's timer needs this. */
export function currentStep() {
  return steps[index] ?? null;
}


/* --------------------------------------------------------------------------
   Moving between steps
   -------------------------------------------------------------------------- */

function save(startedAt = null) {
  if (!recipe) return;

  const existing = storage.getBrewDay();

  storage.setBrewDay({
    recipeId:  recipe.id,
    stepIndex: index,
    startedAt: startedAt ?? existing?.startedAt ?? new Date().toISOString(),
    // Timers are kept PER STEP, not one for the whole brew day.
    //
    // Joel will press Next during the boil to read what is coming, then
    // Back again. With a single shared timer, stepping away threw the
    // running boil timer away and it came back reading 60:00 — which,
    // mid-boil, is a ruined beer. Keyed by step, each timer stays put.
    //
    // Because a timer stores its END TIME rather than a countdown, this
    // does not need writing every second — only when one is started,
    // paused, reset, or an addition is acknowledged.
    timers: { ...(existing?.timers ?? {}), [index]: timerState },

    // ...and each timer records WHICH step it belongs to, by the step's
    // stable key, not just its position. If the recipe is edited between
    // sessions, the steps regenerate and positions shift — the boil timer
    // must not land on the sparge step just because both used to sit at
    // index 3. A timer is only picked back up when the step at that
    // position still carries the same key (see loadTimerForStep).
    timerKeys: { ...(existing?.timerKeys ?? {}), [index]: steps[index]?.key ?? null },
  });
}


export function nextStep() {
  if (index < steps.length - 1) {
    index++;
    loadTimerForStep();
    save();
    render();
  }
}


export function prevStep() {
  if (index > 0) {
    index--;
    loadTimerForStep();
    save();
    render();
  }
}


/* --------------------------------------------------------------------------
   The timer on the current step
   -------------------------------------------------------------------------- */

/**
 * Set up the timer for whichever step is now showing.
 *
 * If the saved brew day has a timer for THIS step, it is picked back up —
 * still running, with the right time left, because it knows when it ends.
 * Otherwise a fresh unstarted timer is made.
 */
function loadTimerForStep(restoreFrom = null) {
  const step = steps[index];
  timer.stopAlarm();
  alerting = [];

  if (!step || !step.timerMinutes) {
    timerState = null;
    timerResetNotice = false;
    stopTicking();
    return;
  }

  const saved = restoreFrom ?? storage.getBrewDay();

  // A timer saved against THIS step of THIS recipe is picked back up —
  // still running, with the right time left, because it knows when it
  // ends rather than how much is left.
  //
  // The step's recorded key must still match, though. Positions are not
  // identities: edit the recipe between sessions and the steps can shift
  // under a saved timer. Keyed by position alone, last week's boil timer
  // could wake up on the sparge step. A mismatch means a fresh timer,
  // which is the safe answer — a new timer costs a tap, a wrong one
  // costs a batch. Saves from before this change carry no keys at all,
  // and likewise start fresh.
  const kept = saved && saved.recipeId === recipe.id
    && saved.timerKeys?.[index] === step.key
    ? saved.timers?.[index]
    : null;

  timerState = kept ?? timer.newTimer(step.timerMinutes);

  // A timer WAS saved against this step of this recipe, but it could not
  // be trusted — the recipe changed between sessions and the step's key
  // moved under it. A fresh timer is the safe answer (a new timer costs
  // a tap, a wrong one costs a batch), but the reset is said out loud
  // rather than swallowed: the time already counted is gone, and he
  // deserves to know why the clock is full. The save that follows
  // rewrites the key, so this fires once per mismatch, not on every
  // visit back to the step.
  const hadSavedTimer = Boolean(
    saved && saved.recipeId === recipe.id && saved.timers?.[index]
  );
  timerResetNotice = hadSavedTimer && kept === null;

  if (timer.isRunning(timerState)) startTicking();
}


/** The timer showing right now, or null. */
export function currentTimer() {
  return timerState;
}


export function startTimer() {
  if (!timerState) return;
  timerState = timer.start(timerState);
  startTicking();
  save();
  render();
}


export function pauseTimer() {
  if (!timerState) return;
  timer.stopAlarm();
  timerState = timer.pause(timerState);
  stopTicking();
  save();
  render();
}


export function resetTimer() {
  if (!timerState) return;
  timer.stopAlarm();
  alerting = [];
  timerState = timer.reset(timerState);
  stopTicking();
  save();
  render();
}


/** Dismiss the yellow banner, marking its additions as dealt with. */
export function acknowledgeAlert() {
  timer.stopAlarm();

  if (alerting.length && timerState) {
    timerState = timer.acknowledge(timerState, alerting);
    save();
  } else if (timerState) {
    // Acknowledging the "time is up" alarm.
    timerState = { ...timerState, finishedAcknowledged: true };
    save();
  }

  alerting = [];
  render();
}


/* --------------------------------------------------------------------------
   The redraw loop
   --------------------------------------------------------------------------
   Four times a second is enough for a seconds display to look smooth, and
   is nothing to a modern device. Note that this loop only DRAWS — it never
   works out the time by counting its own ticks, so a tick it misses while
   the screen is off costs nothing.
   -------------------------------------------------------------------------- */

function startTicking() {
  if (ticking !== null) return;
  ticking = setInterval(tick, 250);
}

function stopTicking() {
  if (ticking !== null) {
    clearInterval(ticking);
    ticking = null;
  }
}

function tick() {
  if (!timerState || !timer.isRunning(timerState)) {
    stopTicking();
    return;
  }

  const step = steps[index];
  const due  = timer.dueAdditions(timerState, step.additions ?? []);

  // Something has to go in now.
  if (due.length && alerting.length === 0) {
    alerting = due;
    timer.playAlarm('addition', true);
    renderAlert();          // without this the alarm sounds but nothing shows
    renderAdditions(step);
  }

  // The timer has run out.
  //
  // finishedFired is what stops this re-firing on every tick: the alarm
  // plays once per overrun, then the repeating pattern inside playAlarm
  // takes over until it is acknowledged. Without the flag the guard below
  // stayed true, and playAlarm restarted four times a second — the
  // two-note pattern blurred into a continuous drone. start() and reset()
  // clear it, so a timer run again can still announce itself.
  const left = timer.remainingMs(timerState);
  if (left <= 0 && !timerState.finishedFired && alerting.length === 0) {
    timerState = {
      ...timerState,
      finishedFired: true,
      finishedAcknowledged: false,
    };
    timer.playAlarm('finished', true);
    renderAlert(true);
  }

  renderClock();
}


/** True when the step on screen is the last one. */
export function onLastStep() {
  return index === steps.length - 1;
}


/* --------------------------------------------------------------------------
   Drawing the current step
   -------------------------------------------------------------------------- */

export function render() {
  if (!recipe || steps.length === 0) return;

  const step  = steps[index];
  const total = steps.length;

  // Two elements, not one dotted string: mid-brew the step number is
  // what he is looking for and the recipe name is reassurance, so they
  // are sized and coloured apart rather than run together.
  document.getElementById('bd-counter').textContent = `Step ${index + 1} of ${total}`;
  document.getElementById('bd-recipe').textContent  = recipe.name;

  document.getElementById('bd-progress').style.width =
    `${((index + 1) / total) * 100}%`;

  document.getElementById('bd-title').textContent  = step.title;
  document.getElementById('bd-detail').textContent = step.detail;

  // Target temperature, only when the step has one.
  const temp = document.getElementById('bd-temp');
  if (step.targetTempF) {
    document.getElementById('bd-temp-value').textContent = `${step.targetTempF}°F`;
    temp.hidden = false;
  } else {
    temp.hidden = true;
  }

  // Timer panel, only when the step has one.
  const panel = document.getElementById('bd-timer');
  if (step.timerMinutes) {
    panel.hidden = false;
    renderClock();
    renderAdditions(step);
  } else {
    panel.hidden = true;
  }

  // The "timer was reset" notice, when there is one to give (see
  // loadTimerForStep). It lives inside the pinned strip, so it is on
  // screen at the exact moment he is wondering why the clock is full.
  const note = document.getElementById('bd-timer-note');
  if (note) {
    note.hidden = !timerResetNotice;
    if (timerResetNotice) {
      note.textContent = 'The timer from your last brew day could not be '
        + 'picked up — the recipe has changed since — so this one starts '
        + 'fresh.';
    }
  }

  renderAlert();

  // Disabled rather than hidden: a button that disappears moves the one
  // beside it, and a moving target is the last thing you want under a wet
  // hand.
  document.getElementById('bd-back').disabled = (index === 0);

  const next = document.getElementById('bd-next');
  next.textContent = onLastStep() ? 'FINISH' : 'NEXT';

  // Back to the top, so a long step does not start half read.
  document.querySelector('#screen-brewday .screen__body').scrollTop = 0;
}



/* --------------------------------------------------------------------------
   Drawing the timer
   -------------------------------------------------------------------------- */

function renderClock() {
  if (!timerState) return;

  const clock = document.getElementById('bd-clock');
  const left  = timer.remainingMs(timerState);

  clock.textContent = timer.formatClock(left);

  // Overrun gets its own colour, so a glance across the barn is enough to
  // tell "still going" from "you are late".
  clock.classList.toggle('is-over', left < 0);
  clock.classList.toggle('is-paused', timer.isPaused(timerState));

  const running = timer.isRunning(timerState);
  document.getElementById('timer-start').textContent =
    timer.isPaused(timerState) && timerState.remainingMs !== timerState.totalMs
      ? 'Resume' : 'Start';
  document.getElementById('timer-start').disabled = running;
  document.getElementById('timer-pause').disabled = !running;
}


/**
 * The additions under the clock. Ones already dealt with are struck
 * through rather than removed, so he can see at a glance what has gone in
 * — useful when he cannot remember whether he added the Irish Moss.
 */
function renderAdditions(step) {
  const holder = document.getElementById('bd-additions');
  holder.replaceChildren();

  const additions = step.additions ?? [];
  if (!additions.length) return;

  const list = document.createElement('ul');
  list.className = 'bd-additions__list';

  for (const addition of additions) {
    const item = document.createElement('li');
    item.className = 'bd-additions__item';

    if (timerState?.acknowledged?.includes(timer.additionKey(addition))) {
      item.classList.add('is-done');
    }

    const when = document.createElement('span');
    when.className = 'bd-additions__when';
    when.textContent = `${addition.atMinute} min`;

    const what = document.createElement('span');
    what.textContent = addition.text;

    item.append(when, what);
    list.append(item);
  }

  holder.append(list);
}


/**
 * The yellow banner. It covers the step text on purpose: when something
 * has to go into the kettle this second, nothing else on the screen
 * matters.
 */
function renderAlert(timeIsUp = false) {
  const banner = document.getElementById('bd-alert');
  const head   = document.getElementById('bd-alert-head');
  const list   = document.getElementById('bd-alert-list');

  const showingAdditions = alerting.length > 0;
  const showingFinished  = timeIsUp
    || (timerState && timer.isRunning(timerState)
        && timer.remainingMs(timerState) <= 0
        && timerState.finishedAcknowledged === false);

  if (!showingAdditions && !showingFinished) {
    banner.hidden = true;
    return;
  }

  list.replaceChildren();

  if (showingAdditions) {
    head.textContent = alerting.length === 1 ? 'ADD NOW' : 'ADD THESE NOW';
    for (const addition of alerting) {
      const item = document.createElement('li');
      item.textContent = addition.text.replace(/^Add /, '');
      list.append(item);
    }
  } else {
    head.textContent = 'TIME IS UP';
    const item = document.createElement('li');
    item.textContent = steps[index].title;
    list.append(item);
  }

  const wasHidden = banner.hidden;
  banner.hidden = false;

  // Belt and braces: the banner is first on the screen, but if he had
  // scrolled down to read the additions list, bring it back into view.
  if (wasHidden) {
    banner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}


/* ==========================================================================
   KEEPING THE SCREEN AWAKE
   --------------------------------------------------------------------------
   A tablet turns its screen off after a minute or two of not being touched.
   During a mash rest, nobody touches anything for an hour — so without
   this, Joel would come back to a black screen every single time, and have
   to wake and unlock the iPad with wet hands to see his timer.

   The Screen Wake Lock API asks the device not to do that. It is only
   held during brew day, never while browsing recipes, because holding a
   screen awake needlessly is just flattening a battery.

   Two things the browser does that have to be worked around:

   1. The lock is dropped automatically whenever the page is hidden — the
      app is switched away from, or the iPad is locked by hand. It does
      NOT come back on its own, so we listen for the page becoming visible
      again and ask for a new one.

   2. It needs a secure connection. That means https, or localhost. On
      GitHub Pages it will work; opening the files directly would not.

   If any of it fails, brew day carries on exactly as before — the screen
   just sleeps as it normally would. Never worth breaking a brew day over.
   ========================================================================== */

let wakeLock = null;


async function keepScreenAwake() {
  if (!('wakeLock' in navigator)) return;

  try {
    wakeLock = await navigator.wakeLock.request('screen');

    // Fires when the browser takes it back, so we are never left thinking
    // we hold a lock we do not.
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (err) {
    // Refused — not a secure connection, battery saver, an older iPad.
    console.warn('Could not keep the screen awake:', err.message);
    wakeLock = null;
  }
}


async function letScreenSleep() {
  if (!wakeLock) return;
  try {
    await wakeLock.release();
  } catch {
    // Already gone. Nothing to do.
  }
  wakeLock = null;
}


/* Coming back to the app after it was hidden: the lock was dropped on the
   way out, so ask for another one — but only if a brew day is still open. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && isBrewing() && !wakeLock) {
    keepScreenAwake();
  }
});


/** True while the screen is being held awake. Shown in Settings. */
export function screenIsHeldAwake() {
  return wakeLock !== null;
}
