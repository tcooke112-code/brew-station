"""Stage 1: BeerXML / DIY Dog -> Brew Station recipe JSON candidates (JSONL)."""
import json, os, re, sys, unicodedata
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor

L_PER_GAL = 3.785411784
KG_TO_LB   = 2.20462262185
KG_TO_OZ   = 35.2739619496
MAX_BYTES  = 400_000          # skip absurdly large files

# ---------- small helpers ----------

def txt(node, tag, default=''):
    el = node.find(tag)
    if el is None or el.text is None:
        return default
    return el.text.strip()

def num(node, tag):
    raw = txt(node, tag)
    if not raw:
        return None
    try:
        v = float(raw)
    except ValueError:
        return None
    if v != v or v in (float('inf'), float('-inf')):
        return None
    return v

def tidy(n):
    """Round a brewing amount so 9.999988 -> 10, 0.4999 -> 0.5."""
    if n is None:
        return None
    r = round(n, 2)
    if abs(r - round(r)) < 0.005:
        return int(round(r))
    if abs(r - round(r, 1)) < 0.005:
        return round(r, 1)
    return r

def clean_name(s):
    s = unicodedata.normalize('NFKC', s or '')
    s = s.replace('™', '').replace('®', '')
    s = re.sub(r'\(exported from [^)]*\)', '', s, flags=re.I)
    s = re.sub(r'\[[^\]]*\]', '', s)
    s = re.sub(r'\s+', ' ', s).strip(' -_,;:/|')
    return s.strip()

# ---------- style mapping ----------

SOUR  = ('sour','lambic','gueuze','geuze','gose','berliner','flanders','oud bruin',
         'wild','brett','funk','saison sour')
WHEAT = ('wheat','weizen','weiss','weisse','witbier','witbier','wit ','hefe','kristal',
         'weizenbock','dunkelweizen','roggenbier')
LAGER = ('lager','pilsner','pilsener','pils','bock','marzen','märzen','oktoberfest',
         'helles','dunkel','schwarzbier','vienna','rauchbier','kellerbier','steam beer',
         'california common','zwickel','festbier','eisbock')
ALE   = ('ale','bitter','pale','saison','tripel','dubbel','quad','barleywine','barley wine',
         'mild','kolsch','kölsch','blonde','amber','brown','belgian','trappist','esb',
         'cream','scottish','irish red','altbier','alt ','old ale','strong','burton')
NOTBEER = ('mead','cider','perry','braggot','cyser','melomel','metheglin','pyment','sake',
           'kombucha','wine','seltzer','soda')

def classify(hay):
    if 'ipa' in hay or 'india pale' in hay:
        return 'ipa'
    if 'stout' in hay:
        return 'stout'
    if 'porter' in hay:
        return 'porter'
    for w in SOUR:
        if w in hay:
            return 'sour'
    for w in WHEAT:
        if w in hay:
            return 'wheat'
    for w in LAGER:
        if w in hay:
            return 'lager'
    for w in ALE:
        if w in hay:
            return 'ale'
    return None


def map_style(style_name, style_type, recipe_name):
    s = (style_name or '').lower()
    t = (style_type or '').lower()
    n = (recipe_name or '').lower()

    by_style = classify(s) if s else None
    by_name  = classify(n)

    # The not-beer veto applies ONLY when nothing else says beer. A "barley
    # wine" is a beer style, and "aged in a red wine barrel" is a process,
    # not a drink - vetting on those words first dropped every barrel-aged
    # BrewDog recipe. Something that matches no style keyword at all and
    # does match a non-beer word is mead, cider or wine: drop it.
    if not by_style and not by_name:
        for w in NOTBEER:
            if w in (s if s else n):
                return None

    # The declared style wins, EXCEPT where it is only the catch-all "ale"
    # and the brewer's own name says something more specific. "Double IPA -
    # Russian Doll" filed under "Imperial Pale Ale" belongs under IPA, which
    # is the filter button Joel will actually reach for.
    if by_style and by_style != 'ale':
        return by_style
    if by_name and by_name != 'ale':
        return by_name
    if by_style or by_name:
        return 'ale'
    if 'lager' in t:
        return 'lager'
    if 'ale' in t:
        return 'ale'
    return 'other'

# ---------- ingredient kinds ----------

EXTRACT_TYPES = ('liquid extract', 'dry extract', 'extract', 'lme', 'dme')
SUGAR_TYPES   = ('sugar', 'other')

SKIP_MISC = ('gypsum','calcium chloride','calcium carbonate','epsom','baking soda',
             'lactic acid','phosphoric','campden','sodium','chalk','burton','salt',
             'ph stabilizer','acid blend','magnesium','potassium','5.2','water agent',
             'clarity ferm','star san','pbw','bleach','iodophor')

def fermentable_kind(ftype, fname):
    ft = (ftype or '').lower()
    fn = (fname or '').lower()
    if any(w in ft for w in EXTRACT_TYPES) or 'extract' in fn or ' lme' in fn or ' dme' in fn:
        if 'malt extract' in fn or 'extract' in ft or 'extract' in fn:
            return 'extract'
    if any(w in ft for w in ('grain','malt','adjunct','roasted','kilned')):
        return 'grain'
    if 'sugar' in ft or 'sugar' in fn or 'honey' in fn or 'syrup' in fn:
        return 'other'
    return 'grain'

# ---------- BeerXML -> recipe ----------

def convert_beerxml(path, source, keep_all=False):
    try:
        if os.path.getsize(path) > MAX_BYTES:
            return None
        root = ET.parse(path).getroot()
    except Exception:
        return None

    rec = root.find('RECIPE') if root.tag == 'RECIPES' else root
    if rec is None:
        return None

    name = clean_name(txt(rec, 'NAME'))
    if len(name) < 3 or len(name) > 70:
        return None
    if not re.search(r'[A-Za-z]{3}', name):
        return None
    # names that are just a date or a number
    if re.fullmatch(r'[\d\s\-/\.]+', name):
        return None

    rtype = txt(rec, 'TYPE').lower()
    if 'all grain' in rtype:
        method = 'all-grain'
    elif 'partial' in rtype or 'extract' in rtype:
        method = 'extract'
    else:
        return None

    batch_l = num(rec, 'BATCH_SIZE')
    if batch_l is None:
        return None
    gal = batch_l / L_PER_GAL
    if not (2.0 <= gal <= 20.0):
        return None

    boil = num(rec, 'BOIL_TIME')
    if boil is None or not (20 <= boil <= 240):
        return None
    boil = int(round(boil))

    style_el = rec.find('STYLE')
    style_name = txt(style_el, 'NAME') if style_el is not None else ''
    style_type = txt(style_el, 'TYPE') if style_el is not None else txt(rec, 'TYPE')
    had_style  = bool(style_name)
    style = map_style(style_name, style_type, name)
    if style is None:
        return None

    ingredients = []
    dry_hops = []

    # --- fermentables ---
    grain_lb = extract_lb = 0.0
    ferms = rec.find('FERMENTABLES')
    if ferms is not None:
        for f in ferms.findall('FERMENTABLE'):
            fname = clean_name(txt(f, 'NAME'))
            amt_kg = num(f, 'AMOUNT')
            if not fname or amt_kg is None or amt_kg <= 0:
                continue
            lb = amt_kg * KG_TO_LB
            if lb > 60 or lb < 0.01:
                continue
            kind = fermentable_kind(txt(f, 'TYPE'), fname)
            if kind == 'grain':
                grain_lb += lb
            elif kind == 'extract':
                extract_lb += lb
            ingredients.append({
                'kind': kind, 'amount': tidy(lb), 'unit': 'lb',
                'name': fname[:60],
                'atMinute': boil if kind == 'extract' else None,
            })

    # --- hops ---
    hop_oz = 0.0
    hops = rec.find('HOPS')
    if hops is not None:
        for h in hops.findall('HOP'):
            hname = clean_name(txt(h, 'NAME'))
            amt_kg = num(h, 'AMOUNT')
            if not hname or amt_kg is None or amt_kg <= 0:
                continue
            oz = amt_kg * KG_TO_OZ
            if oz > 32 or oz < 0.05:
                continue
            hop_oz += oz
            use = txt(h, 'USE').lower()
            t = num(h, 'TIME')
            if 'dry' in use:
                at = None
                dry_hops.append(f"{tidy(oz)} oz {hname}")
            elif 'first wort' in use:
                at = boil
            elif 'whirlpool' in use or 'aroma' in use or 'hopback' in use:
                at = 0
            else:
                at = int(round(t)) if t is not None else None
                if at is not None:
                    at = max(0, min(at, boil))
            ingredients.append({
                'kind': 'hop', 'amount': tidy(oz), 'unit': 'oz',
                'name': hname[:60], 'atMinute': at,
            })

    # --- yeast ---
    yeast_n = 0
    yeasts = rec.find('YEASTS')
    if yeasts is not None:
        for y in yeasts.findall('YEAST'):
            lab = clean_name(txt(y, 'LABORATORY'))
            yn  = clean_name(txt(y, 'NAME'))
            if not yn:
                continue
            full = f"{lab} {yn}".strip() if lab and lab.lower() not in yn.lower() else yn
            yeast_n += 1
            ingredients.append({
                'kind': 'yeast', 'amount': 1, 'unit': 'pkg',
                'name': full[:60], 'atMinute': None,
            })

    # --- miscs ---
    miscs = rec.find('MISCS')
    if miscs is not None:
        for m in miscs.findall('MISC'):
            mn = clean_name(txt(m, 'NAME'))
            if not mn or any(w in mn.lower() for w in SKIP_MISC):
                continue
            is_wt = txt(m, 'AMOUNT_IS_WEIGHT').lower() == 'true'
            amt = num(m, 'AMOUNT')
            if is_wt and amt and 0 < amt * KG_TO_OZ <= 160:
                a, u = tidy(amt * KG_TO_OZ), 'oz'
            elif re.search(r'moss|whirlfloc|nutrient|energizer', mn, re.I):
                a, u = 1, 'tsp'
            else:
                a, u = 1, 'each'
            use = txt(m, 'USE').lower()
            t = num(m, 'TIME')
            at = None
            if 'boil' in use and t is not None:
                at = max(0, min(int(round(t)), boil))
            ingredients.append({
                'kind': 'other', 'amount': a, 'unit': u,
                'name': mn[:60], 'atMinute': at,
            })

    return finish(name, style, method, gal, boil, ingredients, dry_hops,
                  grain_lb, extract_lb, hop_oz, yeast_n, source, had_style,
                  mash=None, ferm_tempF=None, keep_all=keep_all)

# ---------- DIY Dog JSON -> recipe ----------

def convert_diydog(path, source, keep_all=False):
    try:
        d = json.load(open(path, encoding='utf-8'))
    except Exception:
        return None

    name = clean_name(d.get('name') or '')
    if len(name) < 3 or len(name) > 70:
        return None

    vol = (d.get('volume') or {}).get('value')
    if not vol:
        return None
    gal = float(vol) / L_PER_GAL
    if not (2.0 <= gal <= 20.0):
        return None

    boil = 60
    ingredients, dry_hops = [], []
    grain_lb = hop_oz = 0.0

    ing = d.get('ingredients') or {}
    for m in (ing.get('malt') or []):
        mn = clean_name(m.get('name') or '')
        a = (m.get('amount') or {})
        v, u = a.get('value'), (a.get('unit') or '').lower()
        if not mn or not v:
            continue
        kg = float(v) if 'kilogram' in u else float(v) / 1000.0
        lb = kg * KG_TO_LB
        if not (0.01 <= lb <= 60):
            continue
        grain_lb += lb
        ingredients.append({'kind': 'grain', 'amount': tidy(lb), 'unit': 'lb',
                            'name': mn[:60], 'atMinute': None})

    for h in (ing.get('hops') or []):
        hn = clean_name(h.get('name') or '')
        a = (h.get('amount') or {})
        v, u = a.get('value'), (a.get('unit') or '').lower()
        if not hn or not v:
            continue
        g = float(v) if 'gram' in u and 'kilo' not in u else float(v) * 1000.0
        oz = (g / 1000.0) * KG_TO_OZ
        if not (0.05 <= oz <= 32):
            continue
        hop_oz += oz
        add = str(h.get('add') or '').lower()
        if 'dry' in add:
            at = None
            dry_hops.append(f"{tidy(oz)} oz {hn}")
        elif 'whirlpool' in add or 'flameout' in add or 'end' in add or 'aroma' in add:
            at = 0
        elif 'start' in add or 'mash' in add or 'first' in add:
            at = boil
        else:
            try:
                at = max(0, min(int(float(add)), boil))
            except ValueError:
                at = 0
        ingredients.append({'kind': 'hop', 'amount': tidy(oz), 'unit': 'oz',
                            'name': hn[:60], 'atMinute': at})

    yn = ing.get('yeast')
    yeast_n = 0
    if yn:
        yeast_n = 1
        ingredients.append({'kind': 'yeast', 'amount': 1, 'unit': 'pkg',
                            'name': clean_name(str(yn))[:60], 'atMinute': None})

    # real mash + fermentation data, which the BeerXML dumps lack
    mash = None
    mt = ((d.get('method') or {}).get('mash_temp') or [])
    if mt:
        hottest = max(mt, key=lambda s: ((s.get('temp') or {}).get('value') or 0))
        c = (hottest.get('temp') or {}).get('value')
        mins = sum(int(s.get('duration') or 0) for s in mt) or 60
        if c:
            mash = {'tempF': int(round(float(c) * 9 / 5 + 32)), 'minutes': min(int(mins), 180)}
    ferm_tempF = None
    fc = (((d.get('method') or {}).get('fermentation') or {}).get('temp') or {}).get('value')
    if fc:
        ferm_tempF = int(round(float(fc) * 9 / 5 + 32))

    style = map_style(d.get('tagline') or '', 'Ale', name)
    if style is None:
        if not keep_all:
            return None
        style = 'other'      # keep_all: the app has an 'other' bucket; the
                             # app's own validators judge the rest

    return finish(name, style, 'all-grain', gal, boil, ingredients, dry_hops,
                  grain_lb, 0.0, hop_oz, yeast_n, source, bool(d.get('tagline')),
                  mash=mash, ferm_tempF=ferm_tempF, keep_all=keep_all)

# ---------- shared tail: validate, default, score ----------

FERM_DEFAULT = {'lager': (21, 50), 'sour': (21, 72), 'stout': (14, 66),
                'porter': (14, 66), 'wheat': (14, 68)}

def finish(name, style, method, gal, boil, ingredients, dry_hops,
           grain_lb, extract_lb, hop_oz, yeast_n, source, had_style,
           mash, ferm_tempF, keep_all=False):

    # keep_all (the curated single-source rebuild) skips the quality floors -
    # the arbitrary quantity ranges and the "usable schedule" rule - and lets
    # the app's own validateRecipe()/buildSteps() be the only gate. The
    # defaults below still apply, because a recipe object without them is not
    # a recipe the app can render.
    if not keep_all:
        if yeast_n != 1:
            return None                              # need exactly one yeast
        if not (0.25 <= hop_oz <= 40):
            return None
        if method == 'all-grain':
            if not (2.0 <= grain_lb <= 45.0):
                return None
            if not any(i['kind'] == 'grain' for i in ingredients):
                return None
        else:
            if not any(i['kind'] == 'extract' for i in ingredients):
                return None
            if not (1.5 <= extract_lb <= 20.0):
                return None
            mash = None

        if not (3 <= len(ingredients) <= 40):
            return None

        hops_with_time = [i for i in ingredients
                          if i['kind'] == 'hop' and i['atMinute'] is not None]
        if not hops_with_time:
            return None                              # no boil hops = unusable schedule

    if method == 'all-grain' and mash is None:
        mash = {'tempF': 152, 'minutes': 60}         # standard single infusion

    hops_with_time = [i for i in ingredients
                      if i['kind'] == 'hop' and i['atMinute'] is not None]

    days, tempF = FERM_DEFAULT.get(style, (14, 68))
    if ferm_tempF and 45 <= ferm_tempF <= 85:
        tempF = ferm_tempF
    fermentation = [{'stage': 'primary', 'days': days, 'tempF': tempF}]

    notes = []
    if dry_hops:
        notes.append('Dry hop: ' + ', '.join(dry_hops[:6]) + '.')
    if method == 'extract' and any(i['kind'] == 'grain' for i in ingredients):
        notes.append('Steep the grains at 155F for 20 minutes before the extract goes in.')
    notes.append(f'{"All-grain" if method == "all-grain" else "Extract"} recipe, '
                 f'{round(gal, 1)} gal. Imported from the {source} library.')
    if mash and source != 'DIY Dog':
        notes.append('Mash temperature and fermentation length are standard defaults '
                     '- adjust to taste.')

    # ---- score: how good a library candidate is this ----
    score = 0
    if had_style:                      score += 3
    if len(hops_with_time) >= 2:       score += 2
    if len(hops_with_time) >= 3:       score += 1
    if 4.5 <= gal <= 5.75:             score += 3     # Joel's 5 gal default
    if source == 'DIY Dog':            score += 4
    if boil in (60, 90):               score += 1
    words = name.split()
    if 2 <= len(words) <= 6:           score += 2
    if name[:1].isupper():             score += 1
    if re.search(r'\d{1,2}[/\-]\d{1,2}', name):  score -= 4   # "3-29-2012 ipa"
    if name.isupper() or name.islower():         score -= 2
    if sum(c.isdigit() for c in name) > 4:       score -= 2
    if any(i['kind'] == 'other' and i['unit'] == 'each' for i in ingredients): score -= 1
    if 3 <= sum(1 for i in ingredients if i['kind'] == 'grain') <= 8:          score += 1

    return {
        'name': name, 'style': style, 'method': method,
        'batchGallons': tidy(gal), 'mash': mash, 'boilMinutes': boil,
        'ingredients': ingredients, 'fermentation': fermentation,
        'notes': ' '.join(notes), 'customSteps': None,
        '_source': source, '_score': score,
    }

# ---------- driver ----------

def worker(args):
    paths, source, kind, keep_all = args
    out = []
    fn = convert_diydog if kind == 'json' else convert_beerxml
    for p in paths:
        try:
            r = fn(p, source, keep_all)
        except Exception:
            r = None
        if r:
            out.append(r)
    return out

def main():
    source, kind, root, outfile = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    # Fifth argument "keep_all": skip the quality floors in finish() and let
    # the app's own validateRecipe()/buildSteps() be the only gate. Used for
    # the curated single-source rebuild - see data/LIBRARY-HANDOFF.md.
    keep_all = len(sys.argv) > 5 and sys.argv[5] == 'keep_all'
    ext = '.json' if kind == 'json' else '.xml'
    paths = []
    for dirpath, _dirs, files in os.walk(root):
        for f in files:
            if f.endswith(ext):
                paths.append(os.path.join(dirpath, f))
    paths.sort()
    print(f'{source}: {len(paths)} files', flush=True)

    chunks = [(paths[i:i + 500], source, kind, keep_all)
              for i in range(0, len(paths), 500)]
    kept = 0
    with open(outfile, 'w', encoding='utf-8') as fh, ProcessPoolExecutor() as ex:
        for i, batch in enumerate(ex.map(worker, chunks, chunksize=2)):
            for r in batch:
                fh.write(json.dumps(r, ensure_ascii=False) + '\n')
                kept += 1
            if i % 100 == 0:
                print(f'  ...{(i+1)*500} scanned, {kept} kept', flush=True)
    print(f'{source}: kept {kept} of {len(paths)}', flush=True)

if __name__ == '__main__':
    main()
