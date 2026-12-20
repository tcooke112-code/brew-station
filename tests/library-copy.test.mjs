// The library copy, checked without a browser.
//
//     node --test tests/
//
// Regression tests for the 2026-12-20 library rebuild: copying a library
// recipe into Joel's box must fold the brewery's words and the published
// numbers into `notes` (which the editor keeps), and strip every
// library-only field (which the editor would drop on the first save).
// Run them after any change to copyLibraryRecipe in js/storage.js, or to
// the library's extra fields in data/recipe-library.json.
//
// The app's files know nothing about Node, so the test stubs the two
// things storage.js touches — localStorage and fetch — and serves the
// real library file from disk, so the data under test is the shipped data.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const jsDir = path.join(root, 'js');

/* ---- localStorage ----------------------------------------------------- */
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
globalThis.window = globalThis;

/* ---- fetch: serve the real library file from disk --------------------- */
const libDoc = JSON.parse(
  fs.readFileSync(path.join(root, 'data', 'recipe-library.json'), 'utf8'));
globalThis.fetch = async () => ({ ok: true, json: async () => libDoc });

/* ---- import AFTER the stubs exist: storage.js reads both -------------- */
const storage = await import(pathToFileURL(path.join(jsDir, 'storage.js')).href);

const loadResult = await storage.loadLibrary();
assert.equal(loadResult.ok, true, 'the real library file must load');
assert.equal(loadResult.count, libDoc.recipes.length);

// Punk IPA is in the collection, with every metadata field the copy folds.
const punk = libDoc.recipes.find((r) => r.name === 'Punk IPA 2007 - 2010');
assert.ok(punk, 'Punk IPA 2007 - 2010 should be in the library');

test('a library recipe copies into the box with a fresh r_ id', () => {
  const copy = storage.copyLibraryRecipe(punk.id);
  assert.ok(copy, 'copyLibraryRecipe returned nothing');
  assert.match(copy.id, /^r_/);
});

test("the brewery's words and the published numbers survive in notes", () => {
  const copy = storage.copyLibraryRecipe(punk.id);
  assert.ok(copy.notes.includes('Post Modern Classic'), 'tagline');
  assert.ok(copy.notes.includes(punk.description.slice(0, 40)), 'description');
  assert.ok(copy.notes.includes(punk.tips.slice(0, 40)), 'tip');
  assert.ok(copy.notes.includes('6% ABV'), 'abv');
  assert.ok(copy.notes.includes('60 IBU'), 'ibu');
  assert.ok(copy.notes.includes('OG 1.056'), 'original gravity');
  assert.ok(copy.notes.includes('FG 1.010'), 'final gravity');
  assert.ok(copy.notes.includes('First brewed 04/2007'), 'first brewed');
  assert.ok(copy.notes.includes('Good with:'), 'food pairings');
});

test('no library-only field survives on the copy', () => {
  const copy = storage.copyLibraryRecipe(punk.id);
  for (const f of ['description', 'tips', 'taste', 'flavour', 'source',
                   'tagline', 'twist', 'abv', 'ibu', 'targetOG', 'targetFG',
                   'firstBrewed', 'foodPairing']) {
    assert.ok(!(f in copy), `${f} should have been stripped from the copy`);
  }
});

test('the library original is untouched by copying', () => {
  const original = libDoc.recipes.find((r) => r.id === punk.id);
  assert.equal(original.tagline, punk.tagline);
  assert.ok('description' in original, 'the original keeps its own fields');
  assert.ok('source' in original);
});

test('copying a recipe that is not there returns null, not a crash', () => {
  assert.equal(storage.copyLibraryRecipe('lib_ipa_doesnotexist'), null);
});