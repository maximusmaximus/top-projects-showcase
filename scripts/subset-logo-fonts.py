#!/usr/bin/env python3
"""Builds the 10 wordmark fonts for the top-left logo (MAX'S PROJECTS) from the Xerographer Fonts catalog.
Each font is cut down to just the glyphs of the wordmark (M A X S P R O J E C T, space, apostrophe),
saved as WOFF2, and its name table keeps only IDs 1,2,4,6 so no email or other personal info is embedded.
Usage: python3 scripts/subset-logo-fonts.py /path/to/xerographer-fonts   (writes site/fonts/logo/)"""
import json, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = sys.argv[1] if len(sys.argv) > 1 else '/workspace/xerographer-fonts'
OUT = os.path.join(os.path.dirname(__file__), '..', 'site', 'fonts', 'logo')
FONTS = [
  ('Train Station',    'basic/sans-serif/trainstation/TrainStation.ttf'),
  ('Abraxeous Black',  'fancy/retro/abraxeous/AbraxeousBlack.ttf'),
  ('Graphisme Bold',   'fancy/retro/graphisme/Graphisme-Bold.ttf'),
  ('Real Fast',        'fancy/eroded/realfast/RealFast.ttf'),
  ('Fall Harvest',     'fancy/eroded/fallharvest/FallHarvest.ttf'),
  ('Ninja Turtle',     'fancy/horror/ninjaturtle/NinjaTurtle.ttf'),
  ('Dusty Hotels',     'fancy/eroded/dustyhotels/DustyHotels.ttf'),
  ('Crackvetica',      'fancy/eroded/crackvetica/Crackvetica.ttf'),
  ('Shatter Web',      'fancy/eroded/shatterweb/ShatterWeb.ttf'),
  ('Martienso Heavy',  'techno/various/martienso/Martienso-Heavy.ttf'),
]
os.makedirs(OUT, exist_ok=True)
manifest = []
for name, rel in FONTS:
    src = os.path.join(ROOT, 'fonts', rel)
    slug = ''.join(ch for ch in name.lower().replace(' ', '-') if ch.isalnum() or ch == '-')
    cm = TTFont(src, lazy=True).getBestCmap()
    apos = '\u2019' if 0x2019 in cm else "'"
    text = "MAX" + apos + "S PROJECTS"
    assert all(ord(c) in cm for c in text), name
    opts = subset.Options(); opts.flavor = 'woff2'; opts.name_IDs = [1, 2, 4, 6]; opts.name_legacy = False
    opts.notdef_outline = True; opts.layout_features = ['kern']; opts.drop_tables += ['DSIG']
    f = subset.load_font(src, opts)
    s = subset.Subsetter(opts); s.populate(text=text + '\u00a0'); s.subset(f)
    dest = os.path.join(OUT, slug + '.woff2'); subset.save_font(f, dest, opts)
    t = TTFont(dest); sp = t['hmtx'][t.getBestCmap()[32]][0] / t['head'].unitsPerEm
    blob = ' '.join(n.toUnicode() for n in t['name'].names).lower()
    assert '@' not in blob and 'mailto' not in blob, name
    g = t['glyf'][t.getBestCmap()[ord('M')]]; cap = round((g.yMax - 0) / t['head'].unitsPerEm, 3)
    manifest.append({'name': name, 'cap': cap, 'slug': slug, 'file': f'fonts/logo/{slug}.woff2', 'text': text, 'wordSpacing': round(max(0, 0.28 - sp), 3)})
    print(name, os.path.getsize(dest), 'bytes', 'space', round(sp, 3))
json.dump({'text': "MAX’S PROJECTS", 'fonts': manifest}, open(os.path.join(OUT, 'logos.json'), 'w'), indent=1, ensure_ascii=False)
