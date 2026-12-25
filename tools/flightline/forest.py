"""Atlanta's trees: those the Flightline survey found, each where it stands and as tall, and woods filled in where the public aerial photograph's near-infrared shows a dark, closed canopy.
Writes 'grove' (round the airport: x, z, height, 1 for a conifer) and 'wood' (further off, whole metres, 2 for a clump of several) of public/world-atl/things.json, in place of the trees guessed from the picture. Run tools/town.mjs after it.
Usage: AIRPORT=katl FLIGHTLINE= BUILT= forest.py <folder of downloaded pictures> [picture.png]"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from ground import RECT, ours
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
AWAY, CLUMPS, GAP, WIDE, CLOSE = 4300, 900, 16.0, 33.0, 10.0  # metres from the close picture: where woods end, and where a clump stands for several trees; then between two trees, two clumps, and from a tree the survey found
a = AREAS['mid']; M = a['m']; rgb = picture('mid').astype(float); nir = picture('mid', 'nir', 1)[..., 0].astype(float)
ndvi = nd.gaussian_filter((nir - rgb[..., 0]) / (nir + rgb[..., 0] + 1), .7); light = nd.gaussian_filter(rgb.mean(-1), .7)
wood = nd.binary_opening((ndvi > .2) & (light < 104), iterations=1); patch, n = nd.label(wood); wood &= np.bincount(patch.ravel())[patch] * M * M > 700
grows = nd.maximum_filter(ndvi, 5) > .1; look = lambda g, x, z: g[((z - a['z0']) / M).astype(int).clip(0, g.shape[0] - 1), ((x - a['x0']) / M).astype(int).clip(0, g.shape[1] - 1)]
found = json.load(open(os.environ['BUILT'] + '/instances.json')); rows = []
for kind, cone in (('tree_conifer', 1), ('tree_broadleaf', 0)):
    t = np.array(found[kind]); p = ours(t[:, [0, 2]]); k = (t[:, 3] > 2.2) & look(grows, p[:, 0], p[:, 1]); rows.append(np.column_stack([p[k], t[k, 3].clip(0, 32), np.full(k.sum(), cone)])); print(kind, k.sum(), 'of', len(k))
rows = np.concatenate(rows)
paved = nd.map_coordinates(np.asarray(Image.open(WORLD + '/field.webp').convert('RGB'))[..., 0].astype(float), [(rows[:, 1] - RECT[1]) / RECT[3] * 1520 - .5, (rows[:, 0] - RECT[0]) / RECT[2] * 2080 - .5], order=1, cval=0); rows = rows[paved < 128 - 8 * 4]  # at least 4 m off the paving
rng = np.random.default_rng(7); N = AREAS['near']
off = lambda p: np.hypot(np.maximum(np.maximum(N['x0'] - p[:, 0], p[:, 0] - N['x1']), 0), np.maximum(np.maximum(N['z0'] - p[:, 1], p[:, 1] - N['z1']), 0))  # metres from the close picture
def planted(gap, nearest, furthest):
    gx, gz = np.meshgrid(np.arange(a['x0'] + 20, a['x1'] - 20, gap), np.arange(a['z0'] + 20, a['z1'] - 20, gap)); q = np.column_stack([gx.ravel(), gz.ravel()]) + rng.uniform(-.42, .42, (gx.size, 2)) * gap
    d = off(q); return q[look(wood, q[:, 0], q[:, 1]) & (d >= nearest) & (d < furthest)]
q = planted(GAP, 0, CLUMPS); q = q[cKDTree(rows[:, :2]).query(q)[0] > CLOSE]; more = np.column_stack([q, rng.uniform(15, 26, len(q)), (rng.random(len(q)) < .3).astype(float)])
c = planted(WIDE, CLUMPS, AWAY); clump = np.column_stack([c, rng.uniform(14, 22, len(c)), np.full(len(c), 2.)])
rows = rows[(off(rows) < CLUMPS) | ((off(rows) < AWAY) & (rows[:, 2] > 7) & (cKDTree(c).query(rows[:, :2])[0] > WIDE * .7))]; print(len(rows), 'as surveyed,', len(more), 'planted in the woods,', len(clump), 'clumps')
every = np.concatenate([rows, more, clump]); near = (every[:, 0] > N['x0']) & (every[:, 0] < N['x1']) & (every[:, 1] > N['z0']) & (every[:, 1] < N['z1'])
f = WORLD + '/things.json'; things = json.load(open(f)); things['trees'] = []
flatten = lambda r, d: [int(v) if v == int(v) else float(v) for v in np.round(r, d).ravel()]
by = lambda r: r[np.lexsort((r[:, 0], (r[:, 1] // 160)))]
things['grove'] = flatten(by(every[near]), 1); things['wood'] = flatten(np.round(by(every[~near])), 0); json.dump(things, open(f, 'w'), separators=(',', ':')); print(near.sum(), 'round the airport,', (~near).sum(), 'further off')
h = WORLD + '/homes.json'; homes = json.load(open(h)); homes['trees'] = []; json.dump(homes, open(h, 'w'), separators=(',', ':'))
if len(sys.argv) > 2:
    v = (rgb * .8).astype(np.uint8); v[((every[:, 1] - a['z0']) / M).astype(int).clip(0, v.shape[0] - 1), ((every[:, 0] - a['x0']) / M).astype(int).clip(0, v.shape[1] - 1)] = (255, 60, 60); Image.fromarray(v).save(sys.argv[2])
