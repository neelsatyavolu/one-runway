"""data/ksfo/laid.json: how dark each stretch of San Francisco's runways is, and how much rubber lies on it, measured in the public aerial photograph. Numbers only; no picture is kept.
For each runway: 'lay' [from, to, lightness against plain asphalt], stretch by stretch; 'rubber' [every STEP metres] of [lightness against its stretch, for each 2 m out from the middle].
Usage: AIRPORT=ksfo laid.py <folder of downloaded pictures>   (before surfaces.py)"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(os.path.dirname(HERE)); sys.path[:0] = [os.path.dirname(HERE)]
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
STEP, OUT, HAZE = 12, 7, .15
big, left, top, res = mosaic('near', 'rgb', 3); plain = float(os.environ.get('PLAIN', '0'))
if not plain:  # what surfaces.py calls plain: the middle of all the asphalt
    from PIL import Image as I; field = np.array(I.open(GAME + '/public/world-sfo/field.webp').convert('RGB')).astype(int); tar = (field[..., 0] > 136) & (field[..., 1] < 120) & (field[..., 2] < 120)
    seen = np.array(I.open(GAME + '/data/ksfo/repaved.png').resize(tar.shape[::-1], I.BILINEAR)) / 255; plain = float(np.median(seen[tar & (seen < .9)]))

def joints(v, least=10, worth=.05):
    """Splits where the lightness steps: at each joint the two sides differ by `worth` or more over at least `least` metres."""
    out = []
    def cut(a, b):
        if b - a >= 2 * least:
            k = np.arange(a + least, b - least + 1); s = np.concatenate([[0], np.cumsum(v[a:b])]); l = s[k - a] / (k - a); r = (s[-1] - s[k - a]) / (b - k); gain = (l - r) ** 2 * (k - a) * (b - k) / (b - a); i = int(gain.argmax())
            if abs(l[i] - r[i]) > worth and gain[i] > .03: cut(a, int(k[i])); cut(int(k[i]), b); return
        out.append([a, b, float(np.median(v[a:b]))])
    cut(0, len(v)); return out

laid = {}
for r in json.load(open(GAME + '/data/ksfo/network.json'))['runways']:
    o, u = np.array(r['origin'], float), np.array(r['u'], float); s, c = np.arange(0, r['length'], 1.), np.arange(-28, 28.1, .5)
    X, Z = o[0] + u[0] * s[None] - u[1] * c[:, None], o[1] + u[1] * s[None] + u[0] * c[:, None]; mx, my, *_ = merc(X, Z); rgb = np.stack([nd.map_coordinates(big[..., k], [(top - my) / res - .5, (mx - left) / res - .5], order=1, mode='nearest') for k in range(3)], -1)
    light = ((rgb.mean(-1) / 255) ** 2.2 - HAZE) / (plain - HAZE); side = np.abs(c) > 15; lay = nd.median_filter(np.percentile(light[side], 40, axis=0), 7)
    for end, t in r['thresholds'].items():  # under the white bars: as it goes on beyond them
        low = end == r['low']; a, b = (int(max(0, t - 4)), int(t + 56)) if low else (int(t - 56), int(min(len(s), t + 5))); lay[a:b] = np.median(lay[b:b + 25] if low else lay[a - 25:a])
    parts = joints(lay); flat = np.concatenate([np.full(b - a, max(v, .1)) for a, b, v in parts]); rows = []
    for i in range(0, len(s), STEP):
        a, b = max(0, i - 24), min(len(s), i + STEP + 24); rows.append([round(float(np.clip(np.percentile(light[(np.abs(c) >= 2 * k) & (np.abs(c) < 2 * k + 2)][:, a:b] / flat[a:b], 35), .15, 1.05)), 2) for k in range(OUT)])
    laid[r['id']] = dict(lay=[[a, b, round(v, 3)] for a, b, v in parts], step=STEP, rubber=rows); print(r['id'], [(a, b, round(v, 2)) for a, b, v in parts], 'darkest', min(min(x) for x in rows))
json.dump(laid, open(GAME + '/data/ksfo/laid.json', 'w'), separators=(',', ':')); print('plain', round(plain, 3))
