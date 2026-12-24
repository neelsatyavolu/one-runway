"""public/world-sfo/field.webp and wear.webp: what the ground of San Francisco is made of, from the Flightline model.
field: distance to the pavement's edge (red), to the edge of the concrete (green) and of the green paint (blue), 8 steps to a metre about 128.
wear: distance to the nearest taxi line (red) and stand line (green), 6 m across; how dark or pale the surface is (blue), 128 for plain.
Usage: FLIGHTLINE= GROUND= surfaces.py <folder with lines.json>   (needs numpy, pillow, scipy, shapely)"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from banks import BANKS
from ground import DATA, GAME, pieces
X0, Z0, W, H = -340, -1040, 4060, 2960; K, STEP = 2, 2  # drawn at K to the metre, kept at STEP metres a pixel
OUT = GAME + '/public/world-sfo'
NONE, SOIL, HARD, SLAB, LEAF, PLANT = 0, 1, 2, 3, 4, 5
# class, how it is drawn, and its lightness against plain asphalt or concrete; later ones lie on top
KIND = dict(ground_lot=(HARD, .7), ground_street=(HARD, .5), ground_infield=(SOIL, 1), ground_gravel=(SOIL, 1.25), ground_taxiway=(HARD, 1), ground_apron=(HARD, .92), ground_road=(HARD, 1.02), ground_concrete=(SLAB, 1), ground_shoulder=(HARD, 1.13), ground_runway=(HARD, 1), ground_green=(LEAF, 1), concrete_structure=(SLAB, 1.05))
kind = Image.new('L', (W * K, H * K), 0); tone = Image.new('L', (W * K, H * K), 128); lot = Image.new('1', (W * K, H * K), 0); road = Image.new('1', (W * K, H * K), 0); dk, dt, dl, dr = ImageDraw.Draw(kind), ImageDraw.Draw(tone), ImageDraw.Draw(lot), ImageDraw.Draw(road); all_ = {}
for m, at, y, ix, c in pieces('pavement'):
    if m not in KIND: continue
    t = (at[ix] - [X0, Z0]) * K; on = (t[..., 0].max(1) > 0) & (t[..., 0].min(1) < W * K) & (t[..., 1].max(1) > 0) & (t[..., 1].min(1) < H * K); k, light = KIND[m]; col = c[ix[on]].mean(1)
    if k == SOIL and m == 'ground_infield': v = 1 - .55 * col[:, 0] + .75 * col[:, 2]                     # dark soil, pale dust
    else: v = light * (1 + (col[:, 0] / .502 - 1) * 1.05)                                                # its darker and paler pieces
    if k == SLAB: v = np.minimum(v, 1.15)                                                          # new slabs, not white ones
    all_.setdefault(m, []).append((t[on], k, np.clip(v * 128, 1, 255).astype(int)))
for m in KIND:
    for t, k, v in all_.get(m, []):
        for q, l in zip(t.reshape(-1, 6).tolist(), v.tolist()): dk.polygon(q, fill=k); dt.polygon(q, fill=l); dl.polygon(q, fill=int(m == 'ground_lot')); dr.polygon(q, fill=int(m == 'ground_street'))
kind, tone = np.array(kind), np.array(tone).astype(np.float32); town = np.array(lot) | np.array(road)
# splinters of soil the survey left lying across painted islands
lab, n = nd.label(kind == SOIL); size = np.bincount(lab.ravel()); touch = np.unique(lab[nd.binary_dilation(kind == LEAF, iterations=2)])
for i in touch[(touch > 0)]:
    if size[i] < 900 * K * K: kind[lab == i] = LEAF; tone[lab == i] = 128
# hedges and lawns the survey counts as car park or leaves out, by the roads to the terminals
grows = np.array(Image.open(DATA + '/planting.png')).repeat(K, 0).repeat(K, 1); grows[:(380 - Z0) * K] = False
beyond = Image.new('1', (W * K, H * K), 0); ImageDraw.Draw(beyond).polygon([((x - X0) * K, (z - Z0) * K) for x, z in [(-340, 800), (460, 1620), (1180, 1790), (2100, 1920), (-340, 1920)]], fill=1); grows[np.array(beyond)] = False  # across the freeway the picture does better
plant = grows & (np.array(lot) | (kind == NONE)); kind[plant] = PLANT; tone[plant] = 128
dry = Image.new('1', (W * K, H * K), 0)
for b in BANKS: ImageDraw.Draw(dry).polygon([((x - X0) * K, (z - Z0) * K) for x, z in b], fill=1)
dry = np.array(dry) & (kind != LEAF); kind[dry] = SOIL; tone[dry] = 128
# asphalt laid since the survey, or that it did not tell apart: dark in the photograph over a broad patch, once its haze (.15) is taken off
seen = np.array(Image.open(DATA + '/repaved.png').resize((W * K, H * K), Image.BILINEAR)) / 255; tar = kind == HARD; plain = np.median(seen[tar & (seen < .9)]); new = np.clip((seen - .15) / (plain - .15), 0, 1); print('asphalt', round(float(plain), 3), 'dark share', round(float((new[tar] < .8).mean()), 3))
spots, _ = nd.label(tar & (new < .84)); big = np.bincount(spots.ravel()) > 2600 * K * K; big[0] = False; new[~big[spots]] = 1; new = nd.gaussian_filter(new, 1.2 * K)  # a plane that stood there, or its shadow, is no paving
tone[tar] = np.minimum(tone[tar], np.where(new < .84, np.clip(new, .3, 1) ** 1.3 * 128, 255)[tar])
# and pale where it is bleached: shoulders, and lanes few planes use. Not near the stands, where the pale thing may be a plane
gates = Image.new('1', (W * K, H * K), 0); dg = ImageDraw.Draw(gates)
for g in json.load(open(DATA + '/network.json'))['stands'].values(): x, z = (g['stop'][0] - X0) * K, (g['stop'][1] - Z0) * K; dg.ellipse([x - 75 * K, z - 75 * K, x + 75 * K, z + 75 * K], fill=1)
pale = np.clip((seen - .15) / (plain - .15), 1, 1.5); pale[np.array(gates) | (seen > .9)] = 1; pale = nd.gaussian_filter(pale, 1.5 * K); tone[tar] = np.clip(tone[tar] * np.maximum(1, pale)[tar], 0, 190)
# car parks and streets keep the even grey of their own: what the photograph shows there is parked cars
town &= tar; tone[town] = np.where(np.array(road), .5, .7)[town] * 128 * np.clip(nd.gaussian_filter(np.where(seen > .9, plain, seen), 9 * K) / plain, .9, 1.1)[town]
# the runways as laid.py measured them, relaid stretch by relaid stretch and with the rubber on them; the busier pair goes on across the other
gz, gx = np.mgrid[0:H * K, 0:W * K].astype(np.float32); gx, gz = gx / K + X0, gz / K + Z0; laid = json.load(open(DATA + '/laid.json'))
for r in sorted(json.load(open(DATA + '/network.json'))['runways'], key=lambda r: r['id']):
    o, u = r['origin'], r['u']; s, c = (gx - o[0]) * u[0] + (gz - o[1]) * u[1], np.abs((gz - o[1]) * u[0] - (gx - o[0]) * u[1]); on = (s >= 0) & (s < r['length']) & (c < 30.5); l = laid[r['id']]
    flat = np.concatenate([np.full(b - a, np.clip(v, .42, 1.3)) for a, b, v in l['lay']]); worn_ = np.array(l['rubber']); worn_ = np.concatenate([worn_, np.ones((len(worn_), 1))], 1)
    tone[on] = np.clip(flat[np.minimum(s[on].astype(int), len(flat) - 1)] * nd.map_coordinates(worn_, [s[on] / l['step'] - .5, c[on] / 2 - .5], order=1, mode='nearest') * 128, 14, 190)
# the pads beyond the runway ends that are bare concrete, bleached nearly white
pads = Image.new('1', (W * K, H * K), 0); dp = ImageDraw.Draw(pads)
for r in json.load(open(DATA + '/network.json'))['runways']:
    o, u = np.array(r['origin'], float), np.array(r['u'], float); v = np.array([-u[1], u[0]])
    for s0, s1 in ((-190, -1), (r['length'] + 1, r['length'] + 190)): dp.polygon([tuple((o + u * s + v * c - [X0, Z0]) * K) for s, c in ((s0, -31), (s1, -31), (s1, 31), (s0, 31))], fill=1)
pads = np.array(pads) & (kind == SLAB) & (seen > .5) & (seen < .9); tone[pads] = np.clip(tone[pads] * 1.4, 0, 215); print('pale pads', int(pads.sum() / K / K), 'm2')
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
paved = (kind >= HARD) & (kind != PLANT); field = np.stack([near(paved), near(kind == SLAB), near((kind == LEAF) | (kind == PLANT))], -1)  # green and not paved: planted
marks = json.load(open(sys.argv[1] + '/lines.json'))
def lines(polys):
    im = Image.new('1', (W * K, H * K), 0); d = ImageDraw.Draw(im)
    for l in polys: d.line([((x - X0) * K, (z - Z0) * K) for x, z in l], fill=1, width=1)
    return np.clip(small(nd.distance_transform_edt(~np.array(im)) / K) / 6 * 255, 0, 255)
wear = np.stack([lines(marks['taxi']), lines(marks['stands']), (small(tone) / 4).round() * 4], -1)
for name, a in (('field', field), ('wear', wear)):
    Image.fromarray(a.round().astype(np.uint8)).save(f'{OUT}/{name}.webp', lossless=True, quality=100, method=6)
    import os; print(name, a.shape, os.path.getsize(f'{OUT}/{name}.webp') // 1000, 'KB')
if len(sys.argv) > 2: Image.fromarray(np.stack([field[..., 0], field[..., 1], wear[..., 2]], -1).astype(np.uint8)).save(sys.argv[2])
