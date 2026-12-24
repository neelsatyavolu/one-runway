"""Hedges, lawns and trees on San Francisco's own land: where the public aerial photograph's near-infrared says something grows, and the trees the Flightline model found there with their heights.
Writes data/ksfo/planting.png (1 pixel = 1 m, the rectangle of surfaces.py), repaved.png (how light the ground is, 4 m a pixel) and the 'grove' of public/world-sfo/things.json: x, z, height, 1 for a conifer.
Usage: AIRPORT=ksfo FLIGHTLINE= BUILT= planting.py <folder of downloaded pictures>   (after structures.py)"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from banks import BANKS
from ground import DATA, GAME, ours
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
X0, Z0, W, H = -340, -1040, 4060, 2960
box = dict(AREAS['near']); box.update(x0=X0, z0=Z0, x1=X0 + W, z1=Z0 + H); X, Z = grid(box, 1.0); mx, my, _, _ = merc(X, Z)
def picture(kind, bands):
    big, x0, y1, res = mosaic('near', kind, bands); at = [(y1 - my) / res - .5, (mx - x0) / res - .5]
    return np.stack([nd.map_coordinates(big[..., k], at, order=1, mode='nearest') for k in range(bands)], -1).astype(float)
red, nir = picture('rgb', 3)[..., 0], picture('nir', 1)[..., 0]; ndvi = nd.gaussian_filter((nir - red) / (nir + red + 1), 1)
grows = nd.binary_opening(ndvi > .06, iterations=1); lab, n = nd.label(grows); size = np.bincount(lab.ravel()); grows &= size[lab] > 30
Image.fromarray((grows * 255).astype(np.uint8)).convert('1').save(DATA + '/planting.png', optimize=True)
# asphalt laid lately is dark over a broad patch; beside buildings it may only be shade
rgb = picture('rgb', 3); light = (rgb.mean(-1) / 255) ** 2.2; small = light.reshape(H // 4, 4, W // 4, 4).mean((1, 3)); broad = nd.median_filter(small, 5)
tall = np.array(Image.open(DATA + '/tall.png'))[Z0 + 1500:Z0 + 1500 + H, X0 + 1500:X0 + 1500 + W].reshape(H // 4, 4, W // 4, 4).any((1, 3)); broad[nd.binary_dilation(tall, iterations=7)] = 1
Image.fromarray(np.clip(broad * 255, 0, 255).astype(np.uint8)).save(DATA + '/repaved.png', optimize=True)
things = json.load(open(GAME + '/public/world-sfo/things.json')); had = cKDTree(np.array(things['trees']).reshape(-1, 3)[:, [0, 2]])
found = json.load(open(os.environ['BUILT'] + '/instances.json')); grove = []; near = nd.maximum_filter(ndvi, 7); dry = Image.new('1', (W, H), 0)
for b in BANKS: __import__('PIL.ImageDraw').ImageDraw.Draw(dry).polygon([(x - X0, z - Z0) for x, z in b], fill=1)
near[np.array(dry)] = 1  # shrubs there are too dry to show
for kind, cone in (('tree_conifer', 1), ('tree_broadleaf', 0)):
    t = np.array(found[kind]); p = ours(t[:, [0, 2]])
    for (x, z), tall in zip(p, t[:, 3]):
        i, j = int(x - X0), int(z - Z0)
        if not (0 <= i < W and 0 <= j < H) or near[j, i] < .04 or tall < 2.2 or had.query((x, z))[0] < 3: continue
        if any(b[0] < x < b[1] and b[2] < z < b[3] for b in SITE['bare']) or x > 250: grove += [round(x, 1), round(z, 1), round(min(tall, 28), 1), cone]
dark = nd.gaussian_filter(rgb.mean(-1), .8); dark = nd.gaussian_filter(dark, 9) - dark; dark[~np.array(dry)] = 0; had = [(grove[i] - X0, grove[i + 1] - Z0) for i in range(0, len(grove), 4)]
for i, j in sorted(zip(*np.nonzero((dark > 3) & (dark == nd.maximum_filter(dark, 5)))), key=lambda p: -dark[p]):  # the dark dots there are bushes
    if all((x - j) ** 2 + (z - i) ** 2 > 16 for x, z in had): had.append((j, i)); grove += [round(j + X0 + .5, 1), round(i + Z0 + .5, 1), round(1.4 + min(1.6, float(dark[i, j]) / 12), 1), 0]
things['grove'] = grove; json.dump(things, open(GAME + '/public/world-sfo/things.json', 'w'), separators=(',', ':'))
print(len(grove) // 4, 'trees', sum(grove[3::4]), 'conifers;', int(grows.sum()), 'm2 of planting')
