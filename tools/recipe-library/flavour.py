"""
A flavour lexicon: brewing ingredient -> what it tastes and smells like.

Why this file exists
--------------------
The bulk recipe dumps carry no descriptions (Brewtoad: none at all; Brewgr:
90% boilerplate), so there is no prose to search even if copyright allowed it.
But flavour in beer comes mostly from three places - which hops, which yeast,
which malts - and those ARE recorded for every recipe.

So instead of searching text the recipes do not have, we tag each recipe with
the flavours its ingredients are known for. These descriptors are common
brewing knowledge written out here by hand; nothing is copied from the source
dumps or from any hop vendor's catalogue.

Keys are matched loosely against ingredient names - see tag_recipe() - so
"Citra", "Citra (US)", "US Citra Pellets" and "Citra Cryo" all hit the same
entry. Longer keys are tried first, so "Nelson Sauvin" beats "Nelson".
"""

# --------------------------------------------------------------------------
# Hops
# --------------------------------------------------------------------------
HOPS = {
    # --- American citrus and tropical ---
    'citra':            ['citrus', 'grapefruit', 'peach', 'mango', 'lime', 'tropical'],
    'amarillo':         ['orange', 'peach', 'apricot', 'citrus', 'floral'],
    'simcoe':           ['pine', 'passionfruit', 'apricot', 'berry', 'earthy'],
    'cascade':          ['grapefruit', 'citrus', 'floral', 'spicy'],
    'centennial':       ['citrus', 'grapefruit', 'lemon', 'floral'],
    'chinook':          ['pine', 'grapefruit', 'resin', 'spicy'],
    'pioneer':          ['spicy', 'earthy', 'herbal', 'blackcurrant'],
    'columbus':         ['resin', 'dank', 'pungent', 'herbal', 'pepper'],
    'tomahawk':         ['resin', 'dank', 'pungent', 'herbal'],
    'zeus':             ['resin', 'dank', 'pungent', 'herbal'],
    'ctz':              ['resin', 'dank', 'pungent', 'herbal'],
    'mosaic':           ['blueberry', 'tangerine', 'mango', 'papaya', 'pine', 'earthy'],
    'apollo':           ['grapefruit', 'resin', 'citrus', 'pungent'],
    'bravo':            ['orange', 'fruity', 'floral', 'resin'],
    'summit':           ['grapefruit', 'tangerine', 'dank', 'garlic', 'onion'],
    'warrior':          ['clean', 'resin', 'citrus'],
    'nugget':           ['herbal', 'spicy', 'resin', 'pear'],
    'galena':           ['blackcurrant', 'citrus', 'resin'],
    'newport':          ['resin', 'pungent'],
    'cluster':          ['floral', 'spicy', 'resin', 'earthy'],
    'brewers gold':     ['blackcurrant', 'spicy', 'resin', 'fruity'],
    'comet':            ['grapefruit', 'grassy', 'citrus', 'wild'],
    'ahtanum':          ['citrus', 'grapefruit', 'floral', 'earthy'],
    'palisade':         ['apricot', 'floral', 'grassy', 'clean'],
    'glacier':          ['pear', 'citrus', 'herbal', 'mild'],
    'horizon':          ['floral', 'citrus', 'clean', 'spicy'],
    'sorachi ace':      ['lemon', 'lemongrass', 'dill', 'citrus'],
    'azacca':           ['mango', 'papaya', 'pineapple', 'citrus', 'tropical'],
    'el dorado':        ['pineapple', 'pear', 'watermelon', 'candy', 'tropical'],
    'equinox':          ['lime', 'papaya', 'green pepper', 'tropical'],
    'ekuanot':          ['lime', 'papaya', 'green pepper', 'tropical'],
    'idaho 7':          ['tangerine', 'apricot', 'pine', 'tropical'],
    'lemondrop':        ['lemon', 'mint', 'green tea', 'citrus'],
    'calypso':          ['pear', 'apple', 'lime', 'stone fruit'],
    'jarrylo':          ['pear', 'banana', 'orange', 'spicy'],
    'cashmere':         ['lemon', 'melon', 'coconut', 'herbal'],
    'triumph':          ['mango', 'grapefruit', 'floral'],
    'belma':            ['strawberry', 'melon', 'orange', 'tropical'],
    'meridian':         ['apricot', 'citrus', 'fruity', 'floral'],
    'loral':            ['floral', 'lemon', 'pepper', 'dark fruit'],
    'pekko':            ['mint', 'cucumber', 'floral', 'citrus'],
    'eureka':           ['resin', 'dark fruit', 'citrus'],
    'medusa':           ['guava', 'melon', 'apricot'],
    'zappa':            ['mango', 'pineapple', 'mint', 'savoury'],
    'talus':            ['grapefruit', 'rose', 'pine', 'tropical'],
    'strata':           ['passionfruit', 'grapefruit', 'strawberry', 'dank'],
    'sabro':            ['coconut', 'tangerine', 'cream', 'tropical'],
    'denali':           ['pineapple', 'citrus', 'pine'],
    'sultana':          ['pineapple', 'citrus', 'pine'],
    'chelan':           ['citrus', 'floral', 'resin'],
    'tahoma':           ['citrus', 'lemon', 'cedar'],
    'yakima gold':      ['floral', 'citrus', 'mild'],
    'super galena':     ['citrus', 'resin'],
    'zythos':           ['tropical', 'pine', 'grapefruit', 'citrus'],
    'falconer':         ['citrus', 'tropical', 'grapefruit', 'floral'],
    'michigan copper':  ['lemon', 'tropical'],

    # --- American and English noble-ish / aroma ---
    'willamette':       ['floral', 'earthy', 'herbal', 'spicy', 'mild'],
    'crystal':          ['floral', 'spicy', 'woody', 'cinnamon'],
    'mount hood':       ['herbal', 'pine', 'mild'],
    'liberty':          ['floral', 'spicy', 'lemon'],
    'sterling':         ['herbal', 'lemon', 'spicy', 'floral'],
    'ultra':            ['floral', 'spicy'],
    'vanguard':         ['herbal', 'floral', 'woody'],
    'santiam':          ['floral', 'herbal', 'spicy'],

    # --- English ---
    'fuggle':           ['earthy', 'woody', 'grassy', 'herbal', 'mild'],
    'east kent golding':['floral', 'honey', 'earthy', 'spicy', 'lavender'],
    'golding':          ['floral', 'honey', 'earthy', 'spicy'],
    'target':           ['spicy', 'sage', 'herbal', 'earthy'],
    'challenger':       ['spicy', 'cedar', 'green tea', 'floral'],
    'bramling cross':   ['blackcurrant', 'lemon', 'spicy'],
    'pilgrim':          ['spicy', 'lemon', 'pear'],
    'admiral':          ['orange', 'resin', 'herbal'],
    'northdown':        ['woody', 'pine', 'spicy', 'floral'],
    'progress':         ['honey', 'earthy', 'herbal', 'mild'],
    'northern brewer':  ['woody', 'pine', 'mint', 'herbal'],
    'first gold':       ['orange', 'floral', 'spicy'],
    'whitbread':        ['earthy', 'fruity', 'floral'],
    'bullion':          ['blackcurrant', 'resin', 'spicy'],
    'phoenix':          ['spicy', 'pine', 'molasses'],
    'sovereign':        ['floral', 'grassy', 'mild'],
    'boadicea':         ['floral', 'grassy', 'citrus'],

    # --- German and Czech ---
    'hallertau':        ['floral', 'herbal', 'spicy', 'noble', 'mild'],
    'mittelfr':         ['floral', 'herbal', 'spicy', 'noble'],
    'saaz':             ['spicy', 'herbal', 'earthy', 'floral', 'noble'],
    'tettnang':         ['floral', 'herbal', 'spicy', 'noble'],
    'spalt':            ['spicy', 'herbal', 'floral', 'noble'],
    'perle':            ['floral', 'spicy', 'herbal', 'mint'],
    'magnum':           ['clean', 'herbal', 'subtle'],
    'hersbruck':        ['floral', 'herbal', 'spicy', 'mild'],
    'tradition':        ['floral', 'herbal', 'noble'],
    'herkules':         ['resin', 'spicy', 'citrus'],
    'opal':             ['spicy', 'anise', 'citrus'],
    'smaragd':          ['floral', 'fruity', 'spicy'],
    'saphir':           ['tangerine', 'citrus', 'floral', 'spicy'],
    'taurus':           ['herbal', 'spicy', 'resin'],
    'merkur':           ['herbal', 'spicy'],
    'polaris':          ['mint', 'pine', 'eucalyptus'],
    'melon':            ['honeydew', 'melon', 'strawberry', 'fruity'],
    'mandarina':        ['tangerine', 'orange', 'citrus', 'sweet'],
    'styrian':          ['earthy', 'spicy', 'floral', 'lemon'],

    # --- French ---
    'strisselspalt':    ['floral', 'herbal', 'citrus', 'mild'],
    'aramis':           ['herbal', 'citrus', 'spicy'],
    'triskel':          ['floral', 'citrus', 'pear'],
    'barbe rouge':      ['redcurrant', 'strawberry', 'citrus'],
    'bouclier':         ['floral', 'herbal', 'spicy'],

    # --- New Zealand and Australian ---
    'nelson sauvin':    ['white wine', 'gooseberry', 'grape', 'tropical'],
    'motueka':          ['lime', 'lemon', 'tropical', 'mojito'],
    'riwaka':           ['grapefruit', 'citrus', 'passionfruit'],
    'wai-iti':          ['lime', 'peach', 'apricot', 'citrus'],
    'waiiti':           ['lime', 'peach', 'apricot', 'citrus'],
    'rakau':            ['apricot', 'peach', 'resin', 'tropical'],
    'pacific gem':      ['blackberry', 'oak', 'pine'],
    'pacific jade':     ['lemon', 'pepper', 'citrus'],
    'green bullet':     ['raisin', 'pine', 'spicy'],
    'southern cross':   ['lemon', 'pine', 'resin'],
    'sticklebract':     ['pine', 'citrus', 'resin'],
    'galaxy':           ['passionfruit', 'peach', 'citrus', 'tropical'],
    'vic secret':       ['pineapple', 'passionfruit', 'pine', 'tropical'],
    'topaz':            ['resin', 'lychee', 'grassy', 'tropical'],
    'ella':             ['floral', 'anise', 'spicy', 'tropical'],
    'helga':            ['floral', 'herbal', 'mild'],
    'pride of ringwood':['woody', 'herbal', 'resin'],
    'enigma':           ['raspberry', 'melon', 'redcurrant', 'tropical'],
    'cluster ':         ['floral', 'spicy', 'earthy'],
}

# --------------------------------------------------------------------------
# Yeast
# --------------------------------------------------------------------------
YEASTS = {
    'us-05':            ['clean', 'neutral', 'crisp'],
    'us05':             ['clean', 'neutral', 'crisp'],
    '1056':             ['clean', 'neutral', 'crisp'],
    'wlp001':           ['clean', 'neutral', 'crisp'],
    'california ale':   ['clean', 'neutral', 'crisp'],
    'american ale ii':  ['nutty', 'clean', 'citrus'],
    '1272':             ['nutty', 'clean', 'citrus'],
    'american ale':     ['clean', 'neutral', 'crisp'],
    'san diego':        ['clean', 'neutral', 'crisp'],
    'nottingham':       ['clean', 'dry', 'crisp'],
    's-04':             ['fruity', 'estery', 'malty'],
    's04':              ['fruity', 'estery', 'malty'],
    'london ale iii':   ['peach', 'stone fruit', 'juicy', 'hazy'],
    '1318':             ['peach', 'stone fruit', 'juicy', 'hazy'],
    'conan':            ['peach', 'stone fruit', 'juicy', 'hazy'],
    'vermont':          ['peach', 'stone fruit', 'juicy', 'hazy'],
    'london ale':       ['fruity', 'malty', 'estery'],
    '1098':             ['fruity', 'dry', 'crisp'],
    '1968':             ['fruity', 'malty', 'full'],
    'english ale':      ['fruity', 'malty', 'full'],
    'wlp002':           ['fruity', 'malty', 'full'],
    'irish ale':        ['fruity', 'dry', 'malty'],
    '1084':             ['fruity', 'dry', 'malty'],
    'scottish ale':     ['malty', 'fruity', 'smooth'],
    '1728':             ['malty', 'fruity', 'smooth'],
    'wb-06':            ['banana', 'clove', 'spicy', 'phenolic'],
    'wb06':             ['banana', 'clove', 'spicy', 'phenolic'],
    'hefeweizen':       ['banana', 'clove', 'spicy', 'phenolic'],
    'weihenstephan':    ['banana', 'clove', 'spicy', 'phenolic'],
    '3068':             ['banana', 'clove', 'spicy', 'phenolic'],
    'bavarian wheat':   ['banana', 'clove', 'balanced'],
    '3056':             ['banana', 'clove', 'balanced'],
    'american wheat':   ['clean', 'crisp', 'subtle'],
    '1010':             ['clean', 'crisp', 'subtle'],
    't-58':             ['pepper', 'spicy', 'estery'],
    'saison':           ['pepper', 'spicy', 'citrus', 'dry'],
    '3711':             ['pepper', 'spicy', 'citrus', 'dry'],
    '3724':             ['pepper', 'spicy', 'clove', 'dry'],
    'belle saison':     ['pepper', 'spicy', 'citrus', 'dry'],
    'trappist':         ['spicy', 'clove', 'plum', 'estery'],
    'abbey':            ['spicy', 'clove', 'plum', 'estery'],
    'monastery':        ['plum', 'fruity', 'spicy'],
    'wlp500':           ['plum', 'fruity', 'spicy'],
    'belgian ale':      ['spicy', 'pepper', 'fruity'],
    'wlp550':           ['spicy', 'pepper', 'fruity'],
    '1214':             ['spicy', 'clove', 'banana', 'estery'],
    '3787':             ['spicy', 'plum', 'clove', 'estery'],
    'kolsch':           ['clean', 'crisp', 'subtle'],
    'kölsch':      ['clean', 'crisp', 'subtle'],
    '2565':             ['clean', 'crisp', 'subtle'],
    'german ale':       ['clean', 'crisp'],
    'lager':            ['clean', 'crisp', 'malty'],
    's-23':             ['clean', 'crisp', 'malty'],
    'w-34/70':          ['clean', 'crisp', 'malty'],
    '34/70':            ['clean', 'crisp', 'malty'],
    '2124':             ['clean', 'crisp', 'malty'],
    '2007':             ['clean', 'crisp', 'dry'],
    '2278':             ['malty', 'clean', 'full'],
    'pilsen':           ['clean', 'crisp', 'dry'],
    'bohemian':         ['clean', 'malty', 'crisp'],
    'brett':            ['funky', 'barnyard', 'tart', 'leather', 'pineapple'],
    'roeselare':        ['tart', 'sour', 'funky', 'cherry'],
    'lambic':           ['tart', 'sour', 'funky', 'barnyard'],
    'lactobacillus':    ['tart', 'sour', 'lemon'],
    'pediococcus':      ['tart', 'sour', 'funky'],
    'sour':             ['tart', 'sour'],
    'champagne':        ['dry', 'crisp', 'neutral'],
    'wine':             ['dry', 'crisp', 'fruity'],
    'kveik':            ['orange', 'tropical', 'clean'],
}

# --------------------------------------------------------------------------
# Malts, sugars and flavouring additions
# --------------------------------------------------------------------------
MALTS = {
    'chocolate':        ['chocolate', 'coffee', 'roast'],
    'roasted barley':   ['coffee', 'roast', 'dry'],
    'black patent':     ['roast', 'burnt', 'coffee', 'dry'],
    'black malt':       ['roast', 'burnt', 'coffee'],
    'carafa':           ['roast', 'coffee', 'smooth'],
    'midnight wheat':   ['roast', 'chocolate', 'smooth'],
    'special b':        ['raisin', 'plum', 'dark fruit'],
    'special roast':    ['toast', 'biscuit', 'tangy'],
    'crystal':          ['caramel', 'toffee', 'sweet'],
    'caramel':          ['caramel', 'toffee', 'sweet'],
    'caramunich':       ['caramel', 'toffee', 'malty'],
    'caravienne':       ['caramel', 'bready'],
    'carared':          ['caramel', 'bready'],
    'carapils':         ['smooth', 'body'],
    'carafoam':         ['smooth', 'body'],
    'dextrin':          ['smooth', 'body'],
    'munich':           ['malty', 'bready', 'toasty'],
    'vienna':           ['toasty', 'bready', 'malty'],
    'maris otter':      ['bready', 'malty', 'clean'],
    'pale ale malt':    ['bready', 'malty', 'clean'],
    '2-row':            ['bready', 'clean'],
    '2 row':            ['bready', 'clean'],
    'pilsner':          ['clean', 'cracker', 'light'],
    'wheat':            ['bready', 'crisp', 'tart'],
    'rye':              ['spicy', 'pepper', 'bready'],
    'flaked oat':       ['silky', 'smooth', 'creamy'],
    'oatmeal':          ['silky', 'smooth', 'creamy'],
    'flaked barley':    ['creamy', 'body'],
    'honey malt':       ['honey', 'sweet'],
    'biscuit':          ['biscuit', 'toast', 'nutty'],
    'victory':          ['biscuit', 'nutty', 'toast'],
    'amber malt':       ['toast', 'biscuit', 'nutty'],
    'brown malt':       ['toast', 'coffee', 'nutty'],
    'aromatic':         ['malty', 'bready'],
    'melanoidin':       ['malty', 'bready'],
    'smoked':           ['smoke', 'campfire'],
    'rauch':            ['smoke', 'campfire'],
    'peat':             ['smoke', 'earthy'],
    'cherrywood':       ['smoke', 'campfire'],
    'acidulated':       ['tart'],
    'lactose':          ['sweet', 'creamy'],
    'milk sugar':       ['sweet', 'creamy'],
    'candi':            ['caramel', 'sweet', 'plum'],
    'molasses':         ['molasses', 'dark fruit', 'liquorice'],
    'treacle':          ['molasses', 'dark fruit'],
    'brown sugar':      ['caramel', 'sweet'],
    'maple':            ['maple', 'sweet'],
    'honey':            ['honey', 'sweet'],
    'coffee':           ['coffee', 'roast'],
    'espresso':         ['coffee', 'roast'],
    'cocoa':            ['chocolate'],
    'cacao':            ['chocolate'],
    'vanilla':          ['vanilla', 'sweet'],
    'cinnamon':         ['cinnamon', 'spicy'],
    'nutmeg':           ['nutmeg', 'spicy'],
    'ginger':           ['ginger', 'spicy'],
    'coriander':        ['spicy', 'citrus'],
    'orange peel':      ['orange', 'citrus'],
    'orange zest':      ['orange', 'citrus'],
    'lemon':            ['lemon', 'citrus'],
    'lime':             ['lime', 'citrus'],
    'grapefruit':       ['grapefruit', 'citrus'],
    'cherry':           ['cherry', 'fruity'],
    'raspberry':        ['raspberry', 'fruity'],
    'blueberry':        ['blueberry', 'fruity'],
    'blackberry':       ['blackberry', 'fruity'],
    'strawberry':       ['strawberry', 'fruity'],
    'peach':            ['peach', 'stone fruit'],
    'apricot':          ['apricot', 'stone fruit'],
    'mango':            ['mango', 'tropical'],
    'passionfruit':     ['passionfruit', 'tropical'],
    'pineapple':        ['pineapple', 'tropical'],
    'coconut':          ['coconut', 'tropical'],
    'pumpkin':          ['pumpkin', 'spicy'],
    'chili':            ['chilli', 'heat'],
    'chilli':           ['chilli', 'heat'],
    'chipotle':         ['smoke', 'chilli', 'heat'],
    'wasabi':           ['heat', 'savoury'],
    'juniper':          ['juniper', 'pine'],
    'hibiscus':         ['floral', 'tart'],
    'elderflower':      ['floral'],
    'rose':             ['floral', 'rose'],
    'lavender':         ['floral', 'lavender'],
    'mint':             ['mint'],
    'liquorice':        ['liquorice', 'anise'],
    'licorice':         ['liquorice', 'anise'],
    'anise':            ['anise'],
    'oak':              ['oak', 'vanilla', 'woody'],
    'bourbon':          ['bourbon', 'oak', 'vanilla'],
    'whisky':           ['whisky', 'oak'],
    'whiskey':          ['whisky', 'oak'],
}

# Style names carry flavour information of their own.
STYLE_TAGS = {
    'ipa':    ['hoppy', 'bitter'],
    'stout':  ['roast', 'dark'],
    'porter': ['roast', 'dark', 'chocolate'],
    'sour':   ['tart', 'sour'],
    'wheat':  ['bready', 'crisp'],
    'lager':  ['clean', 'crisp'],
}

# Keys sorted longest-first, so "nelson sauvin" wins over "nelson".
_ORDER = {
    'hop':   sorted(HOPS,   key=len, reverse=True),
    'yeast': sorted(YEASTS, key=len, reverse=True),
    'malt':  sorted(MALTS,  key=len, reverse=True),
}
_TABLE = {'hop': HOPS, 'yeast': YEASTS, 'malt': MALTS}

# How loud a flavour is, regardless of how much of it went in. Half a pound of
# chocolate malt defines a stout; nine pounds of pale malt is just the canvas.
LOUD  = {'roast': 3, 'coffee': 3, 'chocolate': 3, 'burnt': 3, 'smoke': 4,
         'campfire': 3, 'liquorice': 2, 'anise': 2, 'chilli': 4, 'heat': 3,
         'sour': 3, 'tart': 2, 'funky': 3, 'barnyard': 3, 'vanilla': 2,
         'coconut': 2, 'bourbon': 2, 'whisky': 2, 'oak': 2, 'mint': 2}
QUIET = {'bready': -2, 'clean': -1, 'light': -1, 'cracker': -1, 'body': -2,
         'smooth': -1, 'mild': -1, 'subtle': -1, 'neutral': -1}


def _adjust(tag, weight):
    return max(1, weight + LOUD.get(tag, 0) + QUIET.get(tag, 0))


def _ing_weight(ing):
    """How much one ingredient contributes, before per-flavour adjustment."""
    kind, at = ing.get('kind'), ing.get('atMinute')
    if kind == 'hop':
        if at is None:   return 6        # dry hop: pure aroma
        if at <= 10:     return 5
        if at <= 30:     return 3
        return 1                         # a 60-minute charge is bitterness
    if kind == 'yeast':
        return 4
    amt = ing.get('amount') or 0
    return 3 if (ing.get('unit') == 'lb' and amt >= 0.5) else 2


_KIND_TABLE = {'hop': 'hop', 'yeast': 'yeast',
               'grain': 'malt', 'extract': 'malt', 'other': 'malt'}



def _lookup(kind, name):
    low = (name or '').lower()
    for key in _ORDER[kind]:
        if key in low:
            return _TABLE[kind][key]
    return None


def tag_recipe(recipe):
    """Flavour descriptors for one recipe, strongest contributors first.

    Hops that go in late (or as a dry hop) drive aroma, so they outweigh a
    bittering charge that boils for an hour; loud flavours like roast and
    smoke outweigh the base malt behind them.
    """
    g = tag_recipe_grouped(recipe, _weights=True)
    merged = {}
    for group in g.values():
        for tag, w in group.items():
            merged[tag] = merged.get(tag, 0) + w
    return [t for t, _ in sorted(merged.items(), key=lambda kv: (-kv[1], kv[0]))]


def tag_recipe_grouped(recipe, _weights=False):
    """Same as tag_recipe, but keeping track of where each flavour came from.

    Useful for writing a readable line about a recipe: "grapefruit and pine"
    belongs in a sentence about hops, "caramel" in one about malt.
    """
    groups = {'hop': {}, 'malt': {}, 'yeast': {}, 'style': {}}

    def add(group, tags, weight):
        for t in tags or ():
            groups[group][t] = groups[group].get(t, 0) + _adjust(t, weight)

    for ing in recipe.get('ingredients', []):
        table = _KIND_TABLE.get(ing.get('kind'))
        if table:
            add(table, _lookup(table, ing.get('name', '')), _ing_weight(ing))

    add('style', STYLE_TAGS.get(recipe.get('style')), 2)

    if _weights:
        return groups
    return {g: [t for t, _ in sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))]
            for g, d in groups.items()}


def _phrase(words):
    """['a','b','c'] -> 'a, b and c'"""
    words = list(words)
    if not words:
        return ''
    if len(words) == 1:
        return words[0]
    return ', '.join(words[:-1]) + ' and ' + words[-1]


# Yeast descriptors that describe a character worth mentioning, as opposed to
# the absence of one. "Clean and neutral" is not news; "banana and clove" is.
_DULL_YEAST = {'clean', 'neutral', 'crisp', 'dry', 'subtle', 'balanced',
               'smooth', 'body', 'full', 'malty'}


def describe_recipe(recipe):
    """One honest line about how a recipe should taste, built from its
    ingredients. This is our own sentence about the facts of the recipe -
    not the original brewer's words, which the source dumps do not carry."""
    g = tag_recipe_grouped(recipe)
    hop = g['hop'][:3]

    # Don't say "caramel and sweet" when caramel already says it, and don't
    # credit the yeast with a note the hops have already been credited for.
    IMPLIED = {'sweet': ('caramel', 'toffee', 'honey', 'candi'),
               'dark fruit': ('raisin', 'plum'),
               'stone fruit': ('peach', 'apricot'),
               'tropical': ('mango', 'pineapple', 'passionfruit', 'papaya')}

    def trim(tags, against):
        out = []
        for t in tags:
            if t in against:
                continue
            if any(x in out or x in against for x in IMPLIED.get(t, ())):
                continue
            out.append(t)
        return out

    hop   = trim(hop, set())
    MALTISH = {'roast', 'dark', 'chocolate'}
    malt_pool = [t for t in g['malt'] if t not in ('body', 'smooth')]
    malt_pool += [t for t in g['style'] if t in MALTISH and t not in malt_pool]
    malt  = trim(malt_pool, set(hop))[:2]
    yeast = trim([t for t in g['yeast'] if t not in _DULL_YEAST],
                 set(hop) | set(malt))[:2]

    bits = []
    if hop:
        bits.append(f'{_phrase(hop).capitalize()} from the hops')
        if malt:
            bits.append(f'over a {_phrase(malt)} malt base')
    elif malt:
        bits.append(f'A {_phrase(malt)} malt base')

    line = ', '.join(bits)
    if yeast:
        tail = f'{_phrase(yeast)} from the yeast'
        line = f'{line}, with {tail}' if line else tail.capitalize()

    return (line + '.') if line else ''
