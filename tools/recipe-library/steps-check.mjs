// Every library recipe must produce a usable brew day, not just validate.
import { buildSteps, waterPlan } from '../../js/steps.js';
import { readFileSync } from 'node:fs';

const doc = JSON.parse(readFileSync(process.argv[2], 'utf8'));
let fail = 0, minSteps = Infinity, maxSteps = 0, timers = 0;
const errs = new Map();
for (const r of doc.recipes) {
  try {
    const steps = buildSteps(r);
    const wp = waterPlan(r);
    if (!Array.isArray(steps) || steps.length < 4) throw new Error(`only ${steps?.length} steps`);
    if (steps.some(s => !s.title || typeof s.title !== 'string')) throw new Error('step with no title');
    if (![...Object.values(wp)].every(v => v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'object')) throw new Error('odd water plan');
    minSteps = Math.min(minSteps, steps.length);
    maxSteps = Math.max(maxSteps, steps.length);
    timers += steps.filter(s => s.timerMinutes).length;
  } catch (e) {
    fail++;
    errs.set(e.message, (errs.get(e.message) || 0) + 1);
    if (fail <= 5) console.log('FAIL', r.id, r.name, '::', e.message);
  }
}
console.log(`built brew days for ${doc.recipes.length - fail}/${doc.recipes.length}`);
console.log(`steps per recipe: ${minSteps}-${maxSteps}, ${(timers/doc.recipes.length).toFixed(1)} timed steps on average`);
if (errs.size) { console.log('errors:'); for (const [k,v] of errs) console.log(`  ${v}  ${k}`); }
