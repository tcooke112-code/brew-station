"""Stage 3: turn picked rows into final Brew Station recipe objects."""
import json, sys, hashlib

src, dest = sys.argv[1], sys.argv[2]
STAMP = '2026-11-30T00:00:00.000Z'

rows = [json.loads(l) for l in open(src, encoding='utf-8')]
out, seen = [], set()
for r in rows:
    h = hashlib.sha1((r['name'] + r['method'] +
                      ''.join(i['name'] for i in r['ingredients'])).encode()).hexdigest()[:8]
    rid = f"lib_{r['style']}_{h}"
    if rid in seen:
        continue
    seen.add(rid)
    out.append({
        'id': rid,
        'name': r['name'],
        'style': r['style'],
        'method': r['method'],
        'batchGallons': r['batchGallons'],
        'mash': r['mash'],
        'boilMinutes': r['boilMinutes'],
        'ingredients': r['ingredients'],
        'fermentation': r['fermentation'],
        'notes': r['notes'],
        'customSteps': None,
        'source': r['_source'],
        'createdAt': STAMP,
        'updatedAt': STAMP,
    })

doc = {
    'schemaVersion': 1,
    'library': "Brew Station starter recipe library",
    'builtAt': STAMP,
    'recipeCount': len(out),
    'sources': [
        {'name': 'DIY Dog', 'detail': "BrewDog's published DIY Dog collection, via the Punk API dataset",
         'url': 'https://github.com/samjbmason/punkapi',
         'terms': 'Free to use, replicate and share; non-commercial use only.'},
        {'name': 'Brewtoad archive', 'detail': 'Preservation dump of Brewtoad.com, shut down 2018',
         'url': 'https://github.com/scheb/brewtoad-beer-recipes',
         'terms': 'No licence stated. Ingredient lists and quantities only; '
                  'no descriptive text was copied.'},
        {'name': 'Brewgr archive', 'detail': 'Preservation dump of Brewgr.com, shut down January 2026',
         'url': 'https://github.com/scheb/brewgr-beer-recipes',
         'terms': 'No licence stated. Ingredient lists and quantities only; '
                  'no descriptive text was copied.'},
    ],
    'recipes': out,
}
# Compact: this is a data file the app fetches, not one anybody reads by hand.
with open(dest, 'w', encoding='utf-8') as fh:
    json.dump(doc, fh, ensure_ascii=False, separators=(',', ':'))

from collections import Counter
print(f'wrote {len(out)} recipes')
print('  by style :', dict(sorted(Counter(r['style'] for r in out).items())))
print('  by method:', dict(Counter(r['method'] for r in out)))
print('  by source:', dict(Counter(r['source'] for r in out)))
