"""
Stage 4: add the reading material and the published numbers.

Every recipe gets, on top of the app's normal fields:

  taste        one generated line on how it should taste, from its ingredients
  flavour      searchable flavour tags, strongest first

And every DIY Dog recipe - which is the whole library since the 2026-12-20
rebuild - also keeps what BrewDog published:

  description  the brewery's own words
  tips         the brewery's brewing tip
  tagline      the brewery's one-line summary
  twist        the brewery's finishing note (late additions, barrel ageing),
               when the tip does not already say it
  abv, ibu, firstBrewed, targetOG, targetFG, foodPairing

DIY Dog's terms allow its text to be used and shared for non-commercial
purposes. The two archive dumps this library used to also draw on are gone:
they carried no prose at all and no licence, and the curation decision
(see data/LIBRARY-HANDOFF.md) was that real recipes with real words beat
recipe count.

Usage:  python3 enrich.py <library.json> <punkapi/data dir> <output.json>
"""
import json, os, re, sys, unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flavour


def key(name):
    s = unicodedata.normalize('NFKD', name or '').encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '', s.lower())


def tidy_prose(s):
    """Collapse the whitespace, keep the words."""
    return re.sub(r'\s+', ' ', (s or '').strip())


def main():
    libfile, punkdir, dest = sys.argv[1], sys.argv[2], sys.argv[3]

    # DIY Dog's published text and numbers, indexed by a loose form of the
    # beer's name.
    prose = {}
    for fn in sorted(os.listdir(punkdir)):
        if not fn.endswith('.json'):
            continue
        try:
            d = json.load(open(os.path.join(punkdir, fn), encoding='utf-8'))
        except Exception:
            continue
        k = key(d.get('name'))
        if k:
            prose[k] = {
                'description': tidy_prose(d.get('description')),
                'tips': tidy_prose(d.get('brewers_tips')),
                'tagline': tidy_prose(d.get('tagline')),
                'abv': d.get('abv'),
                'ibu': d.get('ibu'),
                'firstBrewed': tidy_prose(d.get('first_brewed')),
                'targetOG': d.get('target_og'),
                'targetFG': d.get('target_fg'),
                'foodPairing': [tidy_prose(x) for x in (d.get('food_pairing') or [])
                                if tidy_prose(x)],
                'twist': tidy_prose((d.get('method') or {}).get('twist')),
            }
    print(f'DIY Dog prose indexed : {len(prose)}')

    doc = json.load(open(libfile, encoding='utf-8'))
    matched = tagged = 0
    tag_counts = []

    for r in doc['recipes']:
        tags = flavour.tag_recipe(r)
        r['flavour'] = tags[:14]
        r['taste'] = flavour.describe_recipe(r)
        if tags:
            tagged += 1
        tag_counts.append(len(r['flavour']))

        if r.get('source') == 'DIY Dog':
            p = prose.get(key(r['name']))
            if p:
                if p['description']:
                    r['description'] = p['description']
                    if p['tips']:
                        r['tips'] = p['tips']
                    matched += 1
                if p['tagline']:
                    r['tagline'] = p['tagline']
                if p['abv']:
                    r['abv'] = p['abv']
                if p['ibu']:
                    r['ibu'] = p['ibu']
                if p['firstBrewed']:
                    r['firstBrewed'] = p['firstBrewed']
                if p['targetOG'] and p['targetOG'] > 1000:
                    r['targetOG'] = p['targetOG']
                if p['targetFG'] and p['targetFG'] > 1000:
                    r['targetFG'] = p['targetFG']
                if p['foodPairing']:
                    r['foodPairing'] = p['foodPairing']
                # Keep the twist only where the tip does not already say it.
                if p['twist'] and p['twist'].lower() not in (p['tips'] or '').lower():
                    r['twist'] = p['twist']

    total = len(doc['recipes'])
    diydog = sum(1 for r in doc['recipes'] if r.get('source') == 'DIY Dog')
    print(f'recipes               : {total}')
    print(f'  with flavour tags   : {tagged} ({tagged/total:.0%})')
    print(f'  with a taste line   : {sum(1 for r in doc["recipes"] if r.get("taste"))}'
          f' ({sum(1 for r in doc["recipes"] if r.get("taste"))/total:.0%})')
    print(f'  with real prose     : {matched} of {diydog} DIY Dog recipes')
    tag_counts.sort()
    print(f'  tags per recipe     : median {tag_counts[len(tag_counts)//2]}, '
          f'max {tag_counts[-1]}')

    doc['fields'] = {
        'taste':       'Generated from the ingredients by tools/recipe-library. '
                       'Not the original brewer\'s words.',
        'flavour':     'Searchable flavour tags, strongest contributor first.',
        'description': 'The brewery\'s own published description. Every recipe.',
        'tips':        'The brewery\'s own brewing tip. Every recipe.',
        'tagline':     'The brewery\'s own one-line summary. Every recipe.',
        'twist':       'The brewery\'s published finishing note - late additions '
                       'or barrel ageing. Not on every recipe.',
        'abv':         'Published ABV, percent.',
        'ibu':         'Published IBU. Absent where the source recorded none.',
        'firstBrewed': 'When the brewery first brewed it, as published.',
        'targetOG':    'Target original gravity as published (1052 means 1.052).',
        'targetFG':    'Target final gravity as published.',
        'foodPairing': 'The brewery\'s own food pairings.',
    }

    with open(dest, 'w', encoding='utf-8') as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'\nwrote {dest}  ({os.path.getsize(dest)/1e6:.2f} MB)')


if __name__ == '__main__':
    main()
