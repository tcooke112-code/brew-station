/* ==========================================================================
   Working Dog Brewery — service-worker.js
   --------------------------------------------------------------------------
   This is what makes the app work with no internet.

   A service worker is a small script the browser keeps running in the
   background, separate from the page. Its job here is to keep a copy of
   every file the app needs, and to hand those copies over when the network
   is not there.

   It is not part of the page. It cannot see the screen, the recipes, or
   anything in the app — it only sits between the app and the network. The
   recipes themselves were never on the network anyway; they have lived in
   the browser's own storage since step 2. What this file fixes is the
   app's own files: the HTML, the CSS and the JavaScript, which until now
   had to be fetched from the server every time.

   WHY THIS MATTERS FOR THE BARN

   The brief says the Wi-Fi reaches the barn from the house "likely". A
   brew day cannot depend on likely. With this in place the app opens and
   runs identically whether the Wi-Fi is there or not, and Joel never has
   to know or care which.
   --------------------------------------------------------------------------

   THE ONE RULE YOU MUST REMEMBER

   Change any file in APP_FILES, and you must change CACHE_NAME too.

   The browser decides whether to install a new service worker by comparing
   this file byte for byte with the one it already has. If this file has
   not changed, it keeps the old one — and the old one keeps serving the
   old copies of everything. Bumping the version below both changes this
   file and names a fresh cache to fill, which is what makes an update
   actually arrive.

   Forget it, and you will edit a file, reload, and see the old app, with
   nothing on screen explaining why.
   ========================================================================== */

/* v8: the brew-day fixes. The TIME IS UP alarm fires once per overrun
   instead of on every tick, additions are acknowledged one at a time,
   and a saved timer only returns to the step it was made for.

   v10: the brew-day fixes for wet hands. The clock and its controls are
   pinned above the BACK/NEXT bar so they are always on screen together;
   a brew day already in progress is resumed instead of silently
   restarted; a timer that cannot be picked back up says so; Exit and
   "Add to my recipes" confirm with a toast; Reset asks before wiping a
   clock that has time in it; and short screens get their chrome back. */
const CACHE_NAME = 'brew-barn-v12';

/* Everything the app needs to start. If a file is missing from this list,
   the app will work online and break offline, which is the worst way for
   it to break because you will not notice. */
const APP_FILES = [
  '.',                      // the page itself, requested as the bare address
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/ui.js',
  'js/model.js',
  'js/storage.js',
  'js/steps.js',
  'js/timer.js',
  'js/brewday.js',
  'js/backup.js',
  'js/library.js',

  /* The starter library: 2 MB, and the largest thing here by far. It is
     cached anyway, because a recipe library that needs the internet is no
     use in a barn — which is the whole point of this file. */
  'data/recipe-library.json',

  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/dog-mark.svg',
];


/* --------------------------------------------------------------------------
   INSTALL — fetch everything once and keep it
   -------------------------------------------------------------------------- */

self.addEventListener('install', (event) => {
  // waitUntil tells the browser "I am not finished, do not shut me down".
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Fetched one at a time rather than with addAll, because addAll gives
    // up entirely if any single file 404s — and then NOTHING is cached,
    // with no clue which file was to blame. This way one bad path is
    // reported by name and the rest still work.
    await Promise.all(APP_FILES.map(async (file) => {
      try {
        // `reload` skips the browser's own HTTP cache, so installing picks
        // up the files as they are on the server right now.
        const response = await fetch(file, { cache: 'reload' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await cache.put(file, response);
      } catch (err) {
        console.error(`[service worker] could not cache "${file}":`, err.message);
      }
    }));

    // Take over straight away rather than waiting for every tab to close.
    // Correct here because this app is one page with no half-finished
    // work that a swap could interrupt.
    await self.skipWaiting();
  })());
});


/* --------------------------------------------------------------------------
   ACTIVATE — throw away the previous version's cache
   -------------------------------------------------------------------------- */

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();

    await Promise.all(
      names
        .filter((name) => name.startsWith('brew-barn-') && name !== CACHE_NAME)
        .map((name) => caches.delete(name))
    );

    // Start controlling pages that are already open, so the new version
    // is in charge without needing a second reload.
    await self.clients.claim();
  })());
});


/* --------------------------------------------------------------------------
   FETCH — answer from the cache, fall back to the network
   --------------------------------------------------------------------------
   Cache first, not network first. For an app whose files only change when
   Timothy edits them, going to the network first would mean every reload
   waits on a server that may not be there — slow at best, broken in the
   barn. The version bump above is what delivers an update, not a network
   check on every load.
   -------------------------------------------------------------------------- */

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Only ordinary page loads. Never interfere with anything else.
  if (request.method !== 'GET') return;

  // Only our own files. Anything on another site is none of our business.
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const response = await fetch(request);

      // Something we did not list, fetched successfully: keep it, so it is
      // there next time the network is not.
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }

      return response;
    } catch (err) {
      // Offline and not in the cache. For a page request, hand back the
      // app itself — the recipes are stored on the device, so the app can
      // carry on perfectly well from here.
      if (request.mode === 'navigate') {
        const fallback = await caches.match('index.html');
        if (fallback) return fallback;
      }

      throw err;
    }
  })());
});
