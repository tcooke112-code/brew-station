"""
Stage 4: add the reading material.

Three fields go onto every recipe, and a fourth onto some:

  taste        one generated line on how it should taste, from its ingredients
  flavour      searchable flavour tags, strongest first
  description  the original brewer's own words - DIY Dog recipes only
  tips         DIY Dog's brewing tip - DIY Dog recipes only

Only DIY Dog gets real prose, and that is not a shortcut: the Brewtoad dump
carries no recipe descriptions at all (checked across a 4,000-recipe sample:
100% empty) and Brewgr's are 90% export boilerplate. DIY Dog's terms allow its
text to be used and shared for non-commercial purposes, so those 240 recipes
keep what BrewDog published. The rest get the generated `taste` line, which is
our own sentence about the recipe's own ingredients.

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

    # DIY Dog's published text, indexed by a loose form of the beer's name.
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
            prose[k] = {'description': tidy_prose(d.get('description')),
                        'tips': tidy_prose(d.get('brewers_tips'))}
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
            if p and p['description']:
                r['description'] = p['description']
                if p['tips']:
                    r['tips'] = p['tips']
                matched += 1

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
        'description': 'The brewery\'s own published description. DIY Dog recipes only.',
        'tips':        'The brewery\'s own brewing tip. DIY Dog recipes only.',
    }

    with open(dest, 'w', encoding='utf-8') as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'\nwrote {dest}  ({os.path.getsize(dest)/1e6:.2f} MB)')


if __name__ == '__main__':
    main()
