"""Post-process headless-Chrome renders: verification diffs, PNG exports, favicon PNG + ICO.
usage: python -I postprocess.py <tmpDir> <logoDir>
"""
import sys, json, os
from PIL import Image, ImageChops

tmp, logo = sys.argv[1], sys.argv[2]
crops = json.load(open(os.path.join(tmp, 'crops.json')))
report = []

def load(shot):
    return Image.open(shot['out']).convert('RGBA').crop((0, 0, shot['W'], shot['H']))

for c in crops:
    if c['kind'] == 'verify':
        a, b = load(c['live']).convert('RGB'), load(c['outlined']).convert('RGB')
        bg = a.getpixel((1, 1))
        diff = ImageChops.difference(a, b).convert('L')
        ink_a = sum(1 for p in a.getdata() if max(abs(p[i] - bg[i]) for i in range(3)) > 40)
        changed = sum(1 for v in diff.getdata() if v > 64)
        # overlay: live in red channel, outlined in blue/green -> exact match renders neutral
        la, lb = a.convert('L'), b.convert('L')
        overlay = Image.merge('RGB', (la, lb, lb))
        overlay.save(os.path.join(tmp, f"overlay-{c['pair']}.png"))
        report.append({'pair': c['pair'], 'ink_px': ink_a, 'px_differing': changed,
                       'pct_of_ink': round(100 * changed / max(ink_a, 1), 3),
                       'max_channel_diff': max(diff.getdata())})
    elif c['kind'] == 'png':
        src = load(c['src'])
        for w in c['widths']:
            h = round(w * c['ratio'])
            im = src if src.width == w else src.resize((w, h), Image.LANCZOS)
            im.save(f"{c['out']}-{w}w.png", optimize=True)
    elif c['kind'] == 'favicon':
        load(c['src']).save(c['out'], optimize=True)

fav = os.path.join(logo, 'favicons')
pngs = [os.path.join(fav, f'favicon-{n}.png') for n in (16, 32, 48)]
if all(os.path.exists(p) for p in pngs):
    big = Image.open(pngs[2])
    big.save(os.path.join(fav, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)],
             append_images=[Image.open(pngs[0]), Image.open(pngs[1])])

if report:
    json.dump(report, open(os.path.join(tmp, 'verify-report.json'), 'w'), indent=1)
    for r in report: print(r)
print('done')
