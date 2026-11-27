"""Instance Fraunces at the approved wordmark settings and dump glyph outlines as JSON.
usage: python -I outline_glyphs.py <fonts_dir> <out_json>
"""
import sys, json, os
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen

fonts_dir, out = sys.argv[1], sys.argv[2]
SPECS = {
    'roman': ('Fraunces[SOFT,WONK,opsz,wght].ttf', dict(opsz=72, wght=620, SOFT=50, WONK=1), 'Vıllage'),
    'italic': ('Fraunces-Italic[SOFT,WONK,opsz,wght].ttf', dict(opsz=72, wght=480, SOFT=50, WONK=1), 'Explorers'),
}

def rvrn_map(font):
    """Single substitutions reachable from the rvrn feature (applied by shapers automatically)."""
    m = {}
    if 'GSUB' not in font: return m
    g = font['GSUB'].table
    if not g.FeatureList: return m
    for fr in g.FeatureList.FeatureRecord:
        if fr.FeatureTag != 'rvrn': continue
        for li in fr.Feature.LookupListIndex:
            lk = g.LookupList.Lookup[li]
            for st in lk.SubTable:
                if hasattr(st, 'mapping'): m.update(st.mapping)
    return m

result = {}
for key, (fn, axes, text) in SPECS.items():
    vf = TTFont(os.path.join(fonts_dir, fn))
    inst = instancer.instantiateVariableFont(vf, axes)
    upm = inst['head'].unitsPerEm
    cmap = inst.getBestCmap()
    rv = rvrn_map(inst)
    gs = inst.getGlyphSet()
    hmtx = inst['hmtx']
    glyphs = []
    for ch in text:
        name = cmap[ord(ch)]
        sub = rv.get(name)
        if sub: name = sub
        pen = SVGPathPen(gs)
        gs[name].draw(pen)
        glyphs.append({'ch': ch, 'name': name, 'rvrn': bool(sub), 'adv': hmtx[name][0], 'd': pen.getCommands()})
    result[key] = {'upm': upm, 'axes': axes, 'glyphs': glyphs,
                   'xHeight': getattr(inst['OS/2'], 'sxHeight', None), 'capHeight': getattr(inst['OS/2'], 'sCapHeight', None),
                   'rvrn_count': len(rv)}
    inst.save(os.path.join(os.path.dirname(out), f'fraunces-{key}-wordmark-instance.ttf'))

json.dump(result, open(out, 'w'), indent=1)
for k, v in result.items():
    print(k, 'upm', v['upm'], 'rvrn subs', v['rvrn_count'], [(g['ch'], g['name'], g['adv'], g['rvrn']) for g in v['glyphs']])
