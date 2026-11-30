"""Stage 2: merge sources, drop repeats and same-ingredient recipes, pick a balanced library."""
import json, re, sys, unicodedata, hashlib
from collections import defaultdict

STYLES  = ['ipa', 'lager', 'ale', 'stout', 'porter', 'wheat', 'sour', 'other']
METHODS = ['all-grain', 'extract']

# Words that carry no distinguishing information in an ingredient name.
NOISE = re.compile(
    r'\b(malt|malts|malted|hops?|hopped|pellets?|pellet|leaf|whole|cone|organic|'
    r'barley|grain|liquid|dry|extract|lme|dme|yeast|ale|lager|us|uk|de|nz|au|'
    r'american|british|english|german|belgian|czech|french|slovenian|australian|'
    r'new zealand|canadian|domestic|imported|brand|type|co|inc)\b')

def norm_ing(name):
    """A loose canonical form, so 'Cascade (US)' and 'US Cascade Hops' collide."""
    s = unicodedata.normalize('NFKD', name or '').encode('ascii', 'ignore').decode()
    s = s.lower()
    s = re.sub(r'\([^)]*\)', ' ', s)          # drop "(US)", "(2011)"
    s = re.sub(r'[^a-z0-9\s]', ' ', s)
    s = NOISE.sub(' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s or (name or '').lower().strip()

def norm_name(name):
    s = unicodedata.normalize('NFKD', name or '').encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()

def ing_fingerprint(r):
    """Identity by WHICH ingredients are used - amounts and timings ignored.
       This is the 'same ingredients' rule: two recipes built from the same
       grains, hops and yeast collapse to one."""
    parts = sorted({norm_ing(i['name']) for i in r['ingredients']
                    if i['kind'] != 'other'})
    key = r['method'] + '|' + '|'.join(parts)
    return hashlib.sha1(key.encode()).hexdigest()

def main():
    infiles, outdir, target = sys.argv[1:-2], sys.argv[-2], int(sys.argv[-1])

    rows = []
    for f in infiles:
        with open(f, encoding='utf-8') as fh:
            for line in fh:
                rows.append(json.loads(line))
    print(f'loaded          {len(rows):>7,}')

    # Prefer the best-scoring copy of any duplicate, and DIY Dog over the scrapes.
    src_rank = {'DIY Dog': 2, 'Brewtoad archive': 1, 'Brewgr archive': 0}
    rows.sort(key=lambda r: (-r['_score'], -src_rank.get(r['_source'], 0), r['name']))

    # --- pass 1: exact repeats (same name AND same ingredient set) ---
    seen_exact, stage1 = set(), []
    for r in rows:
        k = (norm_name(r['name']), ing_fingerprint(r))
        if k in seen_exact:
            continue
        seen_exact.add(k)
        stage1.append(r)
    print(f'after repeats   {len(stage1):>7,}   (-{len(rows)-len(stage1):,})')

    # --- pass 2: same name, whatever the ingredients ---
    seen_name, stage2 = set(), []
    for r in stage1:
        k = norm_name(r['name'])
        if k in seen_name:
            continue
        seen_name.add(k)
        stage2.append(r)
    print(f'after same name {len(stage2):>7,}   (-{len(stage1)-len(stage2):,})')

    # --- pass 3: same ingredients, whatever the name ---
    seen_ing, unique = set(), []
    for r in stage2:
        k = ing_fingerprint(r)
        if k in seen_ing:
            continue
        seen_ing.add(k)
        unique.append(r)
    print(f'after same ingr {len(unique):>7,}   (-{len(stage2)-len(unique):,})')

    with open(f'{outdir}/all-unique.jsonl', 'w', encoding='utf-8') as fh:
        for r in unique:
            fh.write(json.dumps(r, ensure_ascii=False) + '\n')

    # --- balanced pick ---
    buckets = defaultdict(list)
    for r in unique:
        buckets[(r['style'], r['method'])].append(r)
    for v in buckets.values():
        v.sort(key=lambda r: -r['_score'])

    # Every style gets a share of both methods; leftovers go to the deepest buckets.
    picked, per = [], {}
    keys = [(s, m) for s in STYLES for m in METHODS]
    base = target // len(keys)
    for k in keys:
        take = min(base, len(buckets[k]))
        per[k] = take
        picked.extend(buckets[k][:take])
    i = 0
    while len(picked) < target:
        k = keys[i % len(keys)]
        if per[k] < len(buckets[k]):
            picked.append(buckets[k][per[k]])
            per[k] += 1
        elif all(per[kk] >= len(buckets[kk]) for kk in keys):
            break
        i += 1

    picked.sort(key=lambda r: (r['style'], r['name'].lower()))
    print(f'\nlibrary picked  {len(picked):>7,}')
    print('\n  style    all-grain  extract   available')
    for s in STYLES:
        ag = sum(1 for r in picked if r['style'] == s and r['method'] == 'all-grain')
        ex = sum(1 for r in picked if r['style'] == s and r['method'] == 'extract')
        av = len(buckets[(s, 'all-grain')]) + len(buckets[(s, 'extract')])
        print(f'  {s:<8} {ag:>9}  {ex:>7}   {av:>9,}')
    print('\n  by source:', {s: sum(1 for r in picked if r['_source'] == s)
                             for s in src_rank})

    with open(f'{outdir}/library.jsonl', 'w', encoding='utf-8') as fh:
        for r in picked:
            fh.write(json.dumps(r, ensure_ascii=False) + '\n')

if __name__ == '__main__':
    main()
