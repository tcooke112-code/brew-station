/* ==========================================================================
   Working Dog Brewery — timer.js
   --------------------------------------------------------------------------
   Two jobs: working out how much time is left, and making a noise.

   THE ONE IDEA THAT MATTERS

   A timer here does not count down. It records the moment it will END, and
   everything else is worked out by subtracting from the clock.

   The obvious way — keep a "minutes remaining" number and take one off
   every second — breaks the moment anything interrupts it. Close the lid,
   switch apps, let the iPad sleep, and the browser stops running the code.
   A counting-down timer quietly loses exactly as much time as it was
   asleep, and nothing on screen says so. A 60-minute boil would finish ten
   minutes late and the beer would be wrong.

   Storing the end time means an interruption cannot cause drift. The app
   wakes up, asks the clock what time it is, and knows the answer
   immediately. It also means we do not have to save anything while the
   timer runs: the end time does not change, so there is nothing to write.

   The brief asks that timers "stay accurate after interruptions". This is
   how, and it is the whole reason.
   ========================================================================== */


/* ==========================================================================
   SOUND
   --------------------------------------------------------------------------
   The alarm is generated, not played from a file. A tone made on the spot
   cannot fail to download, cannot be missing when the barn Wi-Fi is off,
   and adds nothing to what the app has to store. It also means the pitch
   and pattern can differ between "add your hops" and "the boil is over",
   which matters when hands are full and the kettle is loud.
   ========================================================================== */

let audio = null;          // the Web Audio context, once allowed
let repeating = null;      // the handle for an alarm that keeps sounding


/**
 * Allow sound. MUST be called from a real tap or click.
 *
 * Browsers and iPads refuse to make noise until the person has interacted
 * with the page — otherwise every website would blare at you. That rule is
 * why Settings has a "Test the alarm" button: the tap is what unlocks
 * sound for the whole session, and it lets Joel check his volume before
 * he needs it rather than during the boil.
 *
 * @returns {Promise<boolean>} true if sound now works
 */
export async function armSound() {
  try {
    /* iOS silences Web Audio when the ring/silent switch is on, because it
       treats sound from a web page as "ambient" by default — the category
       for things you would not mind missing. A brew alarm is not that: a
       missed boil timer is a ruined batch.

       Declaring the session as "playback" is what music and video apps do,
       and it tells iOS this is sound the user asked for, so it plays
       through the silent switch. It has to be set before the audio context
       exists, which is why it is the first thing here.

       Feature-detected, because only newer Safari has it. Where it is
       missing the alarm still works, just not on silent — which is why the
       Settings screen warns about the switch as well. */
    try {
      if (navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch (err) {
      // Its own guard on purpose. This is a nice-to-have; if setting it
      // ever throws, the alarm must still arm and sound as it did before.
      console.warn('Could not set the audio session type.', err);
    }

    if (!audio) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      audio = new Ctor();
    }
    if (audio.state === 'suspended') await audio.resume();
    return audio.state === 'running';
  } catch (err) {
    console.warn('Sound could not be started.', err);
    return false;
  }
}


/** True if sound has been allowed this session. */
export function soundIsArmed() {
  return audio !== null && audio.state === 'running';
}


/** One beep. `at` is seconds from now. */
function beep(at, seconds, hertz, volume = 0.25) {
  const osc  = audio.createOscillator();
  const gain = audio.createGain();

  osc.type = 'sine';
  osc.frequency.value = hertz;

  const start = audio.currentTime + at;

  // Fading in and out over a few milliseconds stops the click you get when
  // a tone starts or stops at full volume.
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.setValueAtTime(volume, start + seconds - 0.02);
  gain.gain.linearRampToValueAtTime(0, start + seconds);

  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}


/** The three patterns, each deliberately different to the ear. */
const PATTERNS = {
  // Something to add: three quick high notes. Urgent, short.
  addition: () => { beep(0, 0.14, 1050); beep(0.22, 0.14, 1050); beep(0.44, 0.14, 1050); },

  // The timer has run out: two long low notes. Slower, heavier.
  finished: () => { beep(0, 0.45, 620); beep(0.6, 0.45, 520); },

  // Testing the volume: one friendly note.
  test:     () => { beep(0, 0.3, 880); },
};


/**
 * Make a noise.
 * @param {'addition'|'finished'|'test'} kind
 * @param {boolean} [keepGoing] - repeat until stopAlarm() is called
 */
export function playAlarm(kind, keepGoing = false) {
  if (!soundIsArmed()) return false;

  const pattern = PATTERNS[kind] ?? PATTERNS.test;
  pattern();

  if (keepGoing) {
    stopAlarm();
    // Keeps sounding until acknowledged. A single beep is missed over a
    // boiling kettle and an extractor fan.
    repeating = setInterval(() => {
      if (soundIsArmed()) pattern();
    }, 4000);
  }

  return true;
}


/** Silence a repeating alarm. */
export function stopAlarm() {
  if (repeating !== null) {
    clearInterval(repeating);
    repeating = null;
  }
}


/* ==========================================================================
   THE TIME SUMS
   --------------------------------------------------------------------------
   These are pure: give them a state and a moment, and they answer. No
   clocks of their own, no storage, no screen. That makes them easy to
   check — a test can ask "what does this look like two hours from now?"
   without waiting two hours.
   ========================================================================== */

/**
 * @typedef {object} TimerState
 * @property {?number} endsAt      - when it finishes, as a timestamp. Running.
 * @property {?number} remainingMs - time left while PAUSED.
 * @property {number}  totalMs     - the full length, for the progress bar.
 * @property {string[]} acknowledged - additionKey()s of the additions he
 *   has dealt with.
 * @property {boolean} finishedFired - the TIME IS UP alarm has played for
 *   this overrun, so the tick loop leaves it alone.
 * @property {boolean} finishedAcknowledged - he has tapped OK on the
 *   TIME IS UP banner.
 */

/** A timer that has not been started. */
export function newTimer(minutes) {
  return {
    endsAt: null,
    remainingMs: minutes * 60_000,
    totalMs: minutes * 60_000,
    acknowledged: [],
    finishedFired: false,
    finishedAcknowledged: false,
  };
}

export function isRunning(state) {
  return Boolean(state && state.endsAt !== null);
}

export function isPaused(state) {
  return Boolean(state && state.endsAt === null && state.remainingMs !== null);
}


/**
 * How long is left, in milliseconds. Negative once it has overrun.
 * @param {TimerState} state
 * @param {number} [now]
 */
export function remainingMs(state, now = Date.now()) {
  if (!state) return 0;
  if (state.endsAt !== null) return state.endsAt - now;
  return state.remainingMs ?? 0;
}


/** Start, or pick up again after a pause. */
export function start(state, now = Date.now()) {
  return {
    ...state,
    endsAt: now + (state.remainingMs ?? state.totalMs),
    remainingMs: null,
    // A fresh run: the end-of-timer alarm is allowed to fire again.
    finishedFired: false,
    finishedAcknowledged: false,
  };
}


/** Pause, keeping whatever is left. */
export function pause(state, now = Date.now()) {
  return { ...state, endsAt: null, remainingMs: Math.max(0, remainingMs(state, now)) };
}


/** Back to the beginning, not running, and ready to alert again. */
export function reset(state) {
  return {
    ...state,
    endsAt: null,
    remainingMs: state.totalMs,
    acknowledged: [],
    finishedFired: false,
    finishedAcknowledged: false,
  };
}


/**
 * Time as "45:30", or "+2:15" once it has overrun.
 *
 * Showing how long ago it finished matters more than showing zero: if he
 * stepped out and came back, "+6:40" tells him the boil has been going six
 * minutes too long, where "0:00" tells him nothing.
 */
export function formatClock(ms) {
  const over  = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  const mins  = Math.floor(total / 60);
  const secs  = total % 60;
  return `${over ? '+' : ''}${mins}:${String(secs).padStart(2, '0')}`;
}


/**
 * A stable identity for one addition: when it goes in, and what.
 *
 * The minute alone is not enough. A recipe can add hops AND Irish moss
 * at minute 15, and acknowledging the hops must not mark the moss as
 * dealt with. Two identical lines at the same minute share a key, which
 * is right — they are the same instruction.
 *
 * @param {object} addition - an entry from a step's additions list
 * @returns {string}
 */
export function additionKey(addition) {
  return `${addition.atMinute}|${addition.name}|${addition.amount}${addition.unit}`;
}

/**
 * Which additions are due and not yet dealt with.
 *
 * An addition at minute 15 is due once 15 minutes or less remain. If the
 * app was closed through several of them, they all come back due at once
 * — which is correct, and better than silently skipping the ones that
 * passed while nobody was looking.
 *
 * @param {TimerState} state
 * @param {object[]} additions - from the step
 * @param {number} [now]
 */
export function dueAdditions(state, additions, now = Date.now()) {
  if (!isRunning(state)) return [];

  const left = remainingMs(state, now);

  return additions.filter((a) =>
    left <= a.atMinute * 60_000 && !state.acknowledged.includes(additionKey(a))
  );
}


/** The additions still ahead, for showing the schedule. */
export function upcomingAdditions(state, additions, now = Date.now()) {
  const left = remainingMs(state, now);
  return additions.filter((a) => left > a.atMinute * 60_000);
}


/** Mark these additions as dealt with. */
export function acknowledge(state, additions) {
  const keys = additions.map(additionKey);
  return {
    ...state,
    acknowledged: [...new Set([...state.acknowledged, ...keys])],
  };
}
