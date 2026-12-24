"""public/world-sfo/field.webp and wear.webp: what the ground of San Francisco is made of, from the Flightline model.
field: distance to the pavement's edge (red), to the edge of the concrete (green) and of the green paint (blue), 8 steps to a metre about 128.
wear: distance to the nearest taxi line (red) and stand line (green), 6 m across; how dark or pale the surface is (blue), 128 for plain.
Usage: FLIGHTLINE= GROUND= surfaces.py <folder with lines.json>   (needs numpy, pillow, scipy, shapely)"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from ground import DATA, GAME, pieces
X0, Z0, W, H = -340, -1040, 4060, 2960; K, STEP = 2, 2  # drawn at K to the metre, kept at STEP metres a pixel
OUT = GAME + '/public/world-sfo'
NONE, SOIL, HARD, SLAB, LEAF = 0, 1, 2, 3, 4
# class, how it is drawn, and its lightness against plain asphalt or concrete; later ones lie on top
KIND = dict(ground_lot=(HARD, .86), ground_street=(HARD, .72), ground_infield=(SOIL, 1), ground_gravel=(SOIL, 1.25), ground_taxiway=(HARD, 1), ground_apron=(HARD, .72), ground_road=(HARD, 1.02), ground_concrete=(SLAB, 1), ground_shoulder=(HARD, 1.2), ground_runway=(HARD, 1), ground_green=(LEAF, 1), concrete_structure=(SLAB, 1.05))
kind = Image.new('L', (W * K, H * K), 0); tone = Image.new('L', (W * K, H * K), 128); dk, dt = ImageDraw.Draw(kind), ImageDraw.Draw(tone); all_ = {}
for m, at, y, ix, c in pieces('pavement'):
    if m not in KIND: continue
    t = (at[ix] - [X0, Z0]) * K; on = (t[..., 0].max(1) > 0) & (t[..., 0].min(1) < W * K) & (t[..., 1].max(1) > 0) & (t[..., 1].min(1) < H * K); k, light = KIND[m]; col = c[ix[on]].mean(1)
    if k == SOIL and m == 'ground_infield': v = 1 - .55 * col[:, 0] + .75 * col[:, 2]                     # dark soil, pale dust
    else: v = light * (1 + (col[:, 0] / .502 - 1) * .7)                                                # its darker and paler pieces, less stark
    if k == SLAB: v = np.minimum(v, 1.15)                                                          # new slabs, not white ones
    all_.setdefault(m, []).append((t[on], k, np.clip(v * 128, 1, 255).astype(int)))
for m in KIND:
    for t, k, v in all_.get(m, []):
        for q, l in zip(t.reshape(-1, 6).tolist(), v.tolist()): dk.polygon(q, fill=k); dt.polygon(q, fill=l)
kind, tone = np.array(kind), np.array(tone).astype(np.float32)
# splinters of soil the survey left lying across painted islands
lab, n = nd.label(kind == SOIL); size = np.bincount(lab.ravel()); touch = np.unique(lab[nd.binary_dilation(kind == LEAF, iterations=2)])
for i in touch[(touch > 0)]:
    if size[i] < 900 * K * K: kind[lab == i] = LEAF; tone[lab == i] = 128
# under and beside the buildings nothing is drawn: whatever lies next to them goes on beneath
from shapely.geometry import Polygon
from shapely.ops import unary_union
house = Image.new('1', (W * K, H * K), 0); dh = ImageDraw.Draw(house); homes = [t['p'] for t in json.load(open(DATA + '/terminals.json')) if t['kind'] not in ('beam', 'bridge')] + [b['p'] if isinstance(b, dict) else b[0] for b in json.load(open(OUT + '/things.json'))['buildings']]
def rings(p): p = np.array(p, float).reshape(-1, 2); return Polygon(p).buffer(6) if len(p) > 2 else None
for g in getattr(unary_union([r for r in map(rings, homes) if r is not None and r.is_valid]), 'geoms', []): dh.polygon([((x - X0) * K, (z - Z0) * K) for x, z in g.exterior.coords], fill=1)
bare = kind == NONE; d, (iz, ix_) = nd.distance_transform_edt(bare, return_indices=True); under = bare & ((np.array(house) & (d < 45 * K)) | (d < 2.5 * K))
tone[bare] = 0; kind[under] = kind[iz, ix_][under]; tone[under] = tone[iz, ix_][under]
def signed(m): return (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) / K
def small(v): return v.reshape(H // STEP, K * STEP, W // STEP, K * STEP).mean((1, 3))
near = lambda m: np.clip(128 + small(signed(m)) * 8, 0, 255)
paved = kind >= HARD; field = np.stack([near(paved), near(kind == SLAB), near(kind == LEAF)], -1)
marks = json.load(open(sys.argv[1] + '/lines.json'))
def lines(polys):
    im = Image.new('1', (W * K, H * K), 0); d = ImageDraw.Draw(im)
    for l in polys: d.line([((x - X0) * K, (z - Z0) * K) for x, z in l], fill=1, width=1)
    return np.clip(small(nd.distance_transform_edt(~np.array(im)) / K) / 6 * 255, 0, 255)
wear = np.stack([lines(marks['taxi']), lines(marks['stands']), small(tone)], -1)
for name, a in (('field', field), ('wear', wear)):
    Image.fromarray(a.round().astype(np.uint8)).save(f'{OUT}/{name}.webp', lossless=True, quality=100, method=6)
    import os; print(name, a.shape, os.path.getsize(f'{OUT}/{name}.webp') // 1000, 'KB')
if len(sys.argv) > 2: Image.fromarray(np.stack([field[..., 0], field[..., 1], wear[..., 2]], -1).astype(np.uint8)).save(sys.argv[2])
