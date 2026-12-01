/* ==========================================================================
   A worked example of searching the recipe library.
   --------------------------------------------------------------------------
   Not wired into the app - this is the reference implementation, kept here so
   whoever builds the browse screen can lift it. Run it to try queries:

     node search-demo.mjs ../../data/recipe-library.json peachy
     node search-demo.mjs ../../data/recipe-library.json "coffee stout"

   The whole search is the two functions below. At 1,200 recipes a plain scan
   is the right answer - no search library, no index to keep in step. It runs
   in about a millisecond, which is faster than a finger leaves the screen.
   ========================================================================== */

/** Everything about one recipe that is worth searching, as one lowercase blob.
 *  Built once when the library loads, not on every keystroke. */
export function searchableText(recipe) {
  const parts = [
    recipe.name,
    recipe.style,
    recipe.method,
    recipe.taste || '',
    recipe.description || '',
    recipe.tips || '',
    (recipe.flavour || []).join(' '),
    recipe.ingredients.map((i) => i.name).join(' '),
  ];
  return parts.join(' \u0001 ').toLowerCase();
}

/** The stems one query word is allowed to match.
 *
 *  "peachy" -> peachy, peach, peac... no: at most two letters come off and
 *  never below four. Both limits earn their keep. Without the two-letter cap
 *  "blackcurrant" erodes to "blac" and matches every black malt; without the
 *  four-letter floor "smoky" erodes to "smo" and matches "smooth". */
function stems(word) {
  const out = [word];
  for (let cut = word.length - 1; cut >= Math.max(4, word.length - 2); cut--) {
    out.push(word.slice(0, cut));
  }
  return out;
}

/** Turn a typed query into one regex per word, ready to run against many
 *  recipes. Built once per query, not once per recipe.
 *
 *  Each regex is anchored to the start of a word (\b), which matters more than
 *  it looks: a plain substring search for "piney" finds "Alpine", and Joel
 *  gets a page of beers that have nothing piney about them. */
export function queryMatcher(query) {
  return query.toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => new RegExp('\\b(?:' + stems(w).join('|') + ')'));
}

/** Does this recipe match? Every word in the query has to appear somewhere,
 *  so "coffee stout" finds stouts with coffee in them rather than everything
 *  coffee-ish plus every stout. */
export function matches(haystack, regexes) {
  return regexes.every((re) => re.test(haystack));
}

/** Rank hits so the most relevant land first: the name counts for most, then
 *  how high the flavour sits in the recipe's own list, then the description. */
export function score(recipe, regexes) {
  const name = recipe.name.toLowerCase();
  const flav = recipe.flavour || [];
  const desc = (recipe.description || '').toLowerCase();
  let s = 0;
  for (const re of regexes) {
    if (re.test(name)) s += 10;
    const at = flav.findIndex((t) => re.test(t));
    if (at >= 0) s += 8 - Math.min(at, 6);
    if (re.test(desc)) s += 3;
  }
  return s;
}

/* ---------------------------- demo driver ---------------------------- */
import { readFileSync } from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
const doc = JSON.parse(readFileSync(file, 'utf8'));
const blobs = new Map(doc.recipes.map((r) => [r.id, searchableText(r)]));

const queries = rest.length ? [rest.join(' ')]
  : ['peachy', 'tropical', 'coffee stout', 'chocolate porter', 'banana clove',
     'citrusy ipa', 'smoky', 'funky sour', 'piney', 'coconut', 'spicy rye',
     'crisp lager', 'blackcurrant', 'vanilla', 'honey'];

for (const q of queries) {
  const t0 = performance.now();
  const res = queryMatcher(q);
  const hits = doc.recipes
    .filter((r) => matches(blobs.get(r.id), res))
    .map((r) => ({ r, s: score(r, res) }))
    .sort((a, b) => b.s - a.s);
  const ms = (performance.now() - t0).toFixed(1);

  console.log(`\n"${q}" -> ${hits.length} of ${doc.recipes.length} recipes  (${ms} ms)`);
  for (const { r } of hits.slice(0, 3)) {
    console.log(`   ${r.name.slice(0, 34).padEnd(34)} [${r.style}]  ${(r.flavour || []).slice(0, 5).join(', ')}`);
  }
}
