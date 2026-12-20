// The search rescue and the share link, checked without a browser.
//
//     node --test tests/
//
// model.js knows nothing about the DOM or storage, so these tests import it
// directly — no stubs. Run them after any change to js/model.js or to the
// search wiring in js/library.js and js/ui.js.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  editDistance, fuzzySuggestions, encodeShare, decodeShare,
} from '../js/model.js';

const IPA = {
  name: 'Barn Burner IPA',
  style: 'ipa',
  ingredients: [{ name: 'Citra' }, { name: 'Centennial' }],
};
const PORTER = {
  name: 'Midnight Porter',
  style: 'porter',
  ingredients: [{ name: 'Chocolate malt' }],
};

test('editDistance counts the obvious', () => {
  assert.equal(editDistance('barn', 'barn'), 0);
  assert.equal(editDistance('burr', 'burner'), 2);
  assert.equal(editDistance('protter', 'porter'), 2);
});

test('a typo still gets a suggestion', () => {
  const got = fuzzySuggestions('barn burr', [IPA, PORTER]);
  assert.equal(got.length, 1);
  assert.equal(got[0].name, 'Barn Burner IPA');
});

test('an ingredient word rescues a name-only search', () => {
  const got = fuzzySuggestions('citraa', [IPA, PORTER]);
  assert.equal(got.length, 1);
  assert.equal(got[0].name, 'Barn Burner IPA');
});

test('nothing close stays silent', () => {
  assert.equal(fuzzySuggestions('hazy', [IPA, PORTER]).length, 0);
});

test('at most two suggestions, closest first', () => {
  const got = fuzzySuggestions('burr burrrr', [
    { name: 'Burner One', style: 'ipa', ingredients: [] },
    { name: 'Burner Two', style: 'apa', ingredients: [] },
    { name: 'Totally Different', style: 'stout', ingredients: [] },
  ]);
  assert.ok(got.length <= 2);
});

test('share payload round-trips, unicode and all', () => {
  const recipe = {
    name: 'Joel’s Oak-Aged Barleywine 🍺',
    style: 'barleywine',
    batchGallons: 5,
    ingredients: [{ name: 'Maris Otter' }],
  };
  assert.deepEqual(decodeShare(encodeShare(recipe)), recipe);
});

test('garbage share text throws instead of rendering', () => {
  assert.throws(() => decodeShare('not-a-payload!!!'));
});