// The brew-day rules, checked without a browser.
//
//     node --test tests/
//
// These are regression tests for the fixes of 2026-12-11: the TIME IS
// UP alarm firing once per overrun instead of on every tick, additions
// at the same minute being acknowledged one at a time, and saved timers
// only returning to the step they were made for. The last two test the
// resume rules of 2026-12-19: a running timer is picked back up by its
// end time after a reload, and a timer that cannot be picked back up
// says so instead of resetting silently. Run them after any change to
// js/timer.js or js/brewday.js.
//
// The app's files know nothing about Node, so the tests stub the three
// things they touch — localStorage, the DOM and the AudioContext — and
// count the oscillators the alarm creates, which is how many times it
// actually fired.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const jsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js');

/* ---- the clock: timers read Date.now(), and we hold the wheel -------- */
let fakeNow = 1_760_000_000_000;
Date.now = () => fakeNow;

/* ---- localStorage ----------------------------------------------------- */
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

/* ---- AudioContext: every alarm note creates one oscillator ----------- */
let oscillators = 0;
class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
  }
  async resume() { return; }
  createOscillator() {
    oscillators++;
    const node = { type: '', frequency: { value: 0 }, start() {}, stop() {} };
    node.connect = () => node;
    return node;
  }
  createGain() {
    const g = { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } };
    g.connect = () => g;
    return g;
  }
}
globalThis.window = globalThis;
globalThis.AudioContext = FakeAudioContext;
globalThis.webkitAudioContext = FakeAudioContext;

/* ---- the DOM: nothing is drawn anywhere, it only must not throw -------
   Elements are cached by id, because the real document hands the same
   element back every time, and the brew-day "timer was reset" notice is
   checked by reading one back after a render. ---- */
const els = new Map();
function makeEl() {
  return {
    textContent: '', hidden: true, disabled: false, value: '',
    style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    replaceChildren() {}, append() {}, scrollIntoView() {},
    scrollTop: 0,
  };
}
globalThis.document = {
  getElementById: (id) => {
    if (!els.has(id)) els.set(id, makeEl());
    return els.get(id);
  },
  querySelector: () => makeEl(),
  createElement: () => makeEl(),
  addEventListener() {},
};

/* ---- import AFTER the stubs exist: storage.js reads localStorage the
   moment it is loaded --------------------------------------------------- */
const brewday = await import(pathToFileURL(path.join(jsDir, 'brewday.js')).href);
const timerMod = await import(pathToFileURL(path.join(jsDir, 'timer.js')).href);
const storage = await import(pathToFileURL(path.join(jsDir, 'storage.js')).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A recipe whose only step is a one-minute timer, keyed "timed". */
function testRecipe() {
  return {
    id: 'test_recipe',
    name: 'Test Brew',
    style: 'ipa',
    method: 'all-grain',
    batchGallons: 5,
    mash: { tempF: 152, minutes: 60 },
    boilMinutes: 60,
    ingredients: [],
    fermentation: [{ stage: 'primary', days: 14, tempF: 68 }],
    notes: '',
    customSteps: [
      { key: 'timed', title: 'Timed step', detail: 'x',
        targetTempF: null, timerMinutes: 1, additions: [] },
    ],
    createdAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
  };
}

test('the TIME IS UP alarm fires once per overrun, not on every tick', async () => {
  oscillators = 0;
  brewday.startBrewDay(testRecipe());
  await timerMod.armSound();
  brewday.startTimer();

  await sleep(600);
  assert.equal(oscillators, 0, 'nothing sounds while the timer is running');

  fakeNow += 90_000;                 // jump past the end of the one-minute timer
  await sleep(1200);                 // several ticks' worth of them
  assert.equal(oscillators, 2, 'the two-note "finished" pattern, once');
  // Before the finishedFired fix this was ~10: playAlarm restarted on
  // every 250 ms tick and the pattern blurred into a drone.

  brewday.exitBrewDay();             // stops the repeating alarm and the tick loop
});

test('two additions at the same minute are acknowledged one at a time', () => {
  const additions = [
    { atMinute: 15, name: 'Centennial', amount: 1, unit: 'oz',
      text: 'Add 1 oz Centennial' },
    { atMinute: 15, name: 'Irish Moss', amount: 1, unit: 'tsp',
      text: 'Add 1 tsp Irish Moss' },
  ];
  let state = timerMod.start(timerMod.newTimer(60), 0);
  const at15 = 45 * 60_000;          // 15 minutes remain

  let due = timerMod.dueAdditions(state, additions, at15);
  assert.equal(due.length, 2, 'both are due at 15 minutes');

  state = timerMod.acknowledge(state, [due[0]]);
  due = timerMod.dueAdditions(state, additions, at15);
  assert.equal(due.length, 1, 'dealing with one leaves the other due');
  assert.equal(due[0].name, 'Irish Moss');
  // Before the additionKey fix, acknowledging the hops marked minute 15
  // as done, and the moss silently stopped being due.
});

test('a saved timer only returns to the step it was made for', () => {
  const savedWith = (timerKeys) => storage.setBrewDay({
    recipeId: 'test_recipe',
    stepIndex: 0,
    startedAt: '2026-12-11T00:00:00.000Z',
    timers: { 0: { endsAt: null, remainingMs: 30_000, totalMs: 60_000,
                   acknowledged: [] } },
    timerKeys,
  });

  // The step is still where it was: the timer comes back with 30s left.
  savedWith({ 0: 'timed' });
  brewday.startBrewDay(testRecipe());
  assert.equal(brewday.currentTimer().remainingMs, 30_000);

  // The recipe was edited between sessions and the step moved: a fresh
  // timer, not last week's boil waking up on the wrong step.
  savedWith({ 0: 'a-step-that-moved' });
  brewday.startBrewDay(testRecipe());
  assert.equal(brewday.currentTimer().remainingMs, 60_000);
});

test('resuming picks a running timer back up by its end time', () => {
  brewday.startBrewDay(testRecipe());
  brewday.startTimer();
  const endsAt = brewday.currentTimer().endsAt;
  assert.notEqual(endsAt, null, 'the timer is running');

  fakeNow += 25_000;                 // a quarter of the minute goes by

  // "Reload": leave the way Exit does — the saved place and timer stay
  // in storage — and pick the brew day up again the way the Resume
  // button does, at the step it was left on.
  brewday.exitBrewDay();
  const saved = storage.getBrewDay();
  brewday.startBrewDay(testRecipe(), saved.stepIndex, saved.startedAt);

  const state = brewday.currentTimer();
  assert.equal(state.endsAt, endsAt,
    'the recorded end time survives the reload');
  assert.ok(timerMod.isRunning(state), 'and it is still running');

  // 60 seconds started, 25 gone: about 35 left, worked out from the
  // clock. A countdown would have been reading 60:00 again.
  const left = timerMod.remainingMs(state, fakeNow);
  assert.ok(left > 34_000 && left <= 35_000,
    `about 35s left, got ${left}`);

  brewday.exitBrewDay();
});

test('a timer that cannot be picked back up says so', () => {
  const savedBrewDayWith = (timerKeys) => storage.setBrewDay({
    recipeId: 'test_recipe',
    stepIndex: 0,
    startedAt: '2026-12-19T00:00:00.000Z',
    timers: { 0: { endsAt: null, remainingMs: 30_000, totalMs: 60_000,
                   acknowledged: [], finishedFired: false,
                   finishedAcknowledged: false } },
    timerKeys,
  });

  // The recipe was edited between sessions and the step's key moved:
  // a fresh timer — and the screen says why, instead of resetting
  // silently.
  savedBrewDayWith({ 0: 'a-step-that-moved' });
  brewday.startBrewDay(testRecipe());
  assert.equal(brewday.currentTimer().remainingMs, 60_000,
    "a fresh timer, not last session's 30 seconds");
  assert.equal(document.getElementById('bd-timer-note').hidden, false,
    'and it says the saved one was reset');

  // With the key intact the timer comes back quietly — nothing to say.
  savedBrewDayWith({ 0: 'timed' });
  brewday.startBrewDay(testRecipe());
  assert.equal(brewday.currentTimer().remainingMs, 30_000);
  assert.equal(document.getElementById('bd-timer-note').hidden, true,
    'a timer that comes back needs no explanation');

  brewday.exitBrewDay();
});