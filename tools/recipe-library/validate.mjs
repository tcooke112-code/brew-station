// Validate every library recipe with the app's OWN rules, not a copy of them.
import { validateRecipe, STYLES, METHODS, UNITS } from '../../js/model.js';
import { readFileSync } from 'node:fs';

const doc = JSON.parse(readFileSync(process.argv[2], 'utf8'));
let bad = 0;
const tally = new Map();
for (const r of doc.recipes) {
  const problems = validateRecipe(r);
  if (problems.length) {
    bad++;
    for (const p of problems) {
      const k = p.replace(/"[^"]*"/g, '"…"').replace(/Ingredient \d+/, 'Ingredient N');
      tally.set(k, (tally.get(k) || 0) + 1);
    }
    if (bad <= 5) console.log('FAIL', r.id, r.name, '::', problems.join(' | '));
  }
}
console.log(`\nchecked ${doc.recipes.length}, failed ${bad}`);
if (tally.size) { console.log('\nreasons:'); for (const [k, v] of [...tally].sort((a,b)=>b[1]-a[1])) console.log(`  ${v}  ${k}`); }

// sanity: ids unique, styles/units known
const ids = new Set(doc.recipes.map(r => r.id));
console.log('unique ids:', ids.size === doc.recipes.length);
const okStyle = doc.recipes.every(r => STYLES.some(s => s.id === r.style));
const okMethod = doc.recipes.every(r => METHODS.some(m => m.id === r.method));
const okUnit = doc.recipes.every(r => r.ingredients.every(i => UNITS.includes(i.unit)));
console.log('styles ok:', okStyle, '| methods ok:', okMethod, '| units ok:', okUnit);
