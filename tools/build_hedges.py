"""Low hedges north of the runway: rows of shrubs where the picture shows a dark green or dark line beside pale ground. python3 tools/build_hedges.py"""
import json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter, uniform_filter
from scipy.spatial import cKDTree
OUT = 'public/world'; X0, Z0, SPAN = -1130, -1280, 5120
a = np.asarray(Image.open(f'{OUT}/near.webp').convert('RGB')).astype(float); m = SPAN / a.shape[1]
lum = a.mean(-1); green = a[..., 1] - (a[..., 0] + a[..., 2]) / 2; near = gaussian_filter(lum, .7); wide = uniform_filter(lum, 41)
hedge = (near < 88) & (near < wide - 26) & (gaussian_filter(green, 1) > 1.5) & (gaussian_filter(a[..., 2] - a[..., 0], 1) < 6)
tarp = maximum_filter((uniform_filter(((lum < 82) & (a[..., 2] > a[..., 0] + 3)).astype(float), 5) > .93), 9) # dark sheets laid on the ground have hedge-coloured edges
hedge &= ~tarp
things = json.load(open(f'{OUT}/things.json')); roads = json.load(open(f'{OUT}/roads.json')); T = things['trees']; trees = cKDTree([(T[i], T[i + 2]) for i in range(0, len(T), 3)])
boxes = [(min(b['p'][::2]) - 1, max(b['p'][::2]) + 1, min(b['p'][1::2]) - 1, max(b['p'][1::2]) + 1) for b in things['buildings']]
rng = np.random.default_rng(5); out = []; taken = set()
j, i = np.nonzero(hedge); order = rng.permutation(len(j))
for k in order:
    x, z = X0 + (i[k] + .5) * m, Z0 + (j[k] + .5) * m
    if not (-120 < x < 1330 and -900 < z < -128): continue
    key = (int(x // 2.6), int(z // 2.6))
    if key in taken or trees.query((x, z))[0] < 3 or any(b[0] < x < b[1] and b[2] < z < b[3] for b in boxes): continue
    taken.add(key); out += [round(x, 1), round(z, 1)]
# a lone dot is a car or a stain, not a hedge
P = np.array(out).reshape(-1, 2); tree = cKDTree(P); keep = [len(v) >= 5 for v in tree.query_ball_point(P, 8)]; P = P[keep]
print(len(P)); json.dump([float(v) for v in P.flatten()], open(f'{OUT}/hedges.json', 'w'), separators=(',', ':'))
crop = Image.open(f'{OUT}/near.webp').convert('RGB').crop((int((-120 - X0) / m), int((-900 - Z0) / m), int((1330 - X0) / m), int((-128 - Z0) / m))); mark = crop.copy(); px = mark.load()
for x, z in P:
    u, v = int((x + 120) / m), int((z + 900) / m)
    if 0 <= u < mark.width and 0 <= v < mark.height: px[u, v] = (255, 0, 0)
s = Image.new('RGB', (crop.width, crop.height * 2)); s.paste(crop, (0, 0)); s.paste(mark, (0, crop.height)); s.save('shots/hedges.png')
