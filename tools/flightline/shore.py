"""San Francisco's water line as Flightline surveyed it, and the bank of broken rock behind it, into public/world-sfo/mask.webp:
red, metres to the water (as build_scene.py's `land` step draws it, which knows only the map's coastline); green, how wide the bank is there; blue, the salt marsh.
AIRPORT=ksfo python tools/flightline/shore.py [debug.png]"""
import json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import ground
from areas import AREAS, WORLD
def survey():
    """Each stretch as the foot of its bank, water on the right, and the bank's width there: the finer survey stands in for the stations it covers."""
    at = f'{ground.FLIGHTLINE}/airports/sfo/'; rows = {r['name']: r['toe'] for r in json.load(open(at + 'shoreline.json'))['stretches']}
    for part in json.load(open(at + 'shoreline-detail.json'))['stretches']:
        whole, fine = rows[part['name']], part['toe']; first, last = (int(np.argmin([np.hypot(r[0] - e[0], r[1] - e[1]) for r in whole])) for e in (fine[0], fine[-1])); rows[part['name']] = whole[:first] + fine + whole[last + 1:]
    for toe in rows.values(): yield ground.ours(np.array(toe, float)[:, :2]), np.array(toe, float)[:, 2]
M, REACH, WIDTH = 8.0, 64.0, 12.0  # metres a pixel; how far from the surveyed line it holds; green steps a metre
a = AREAS['mid']; path = f'{WORLD}/mask.webp'; old = np.asarray(Image.open(path).convert('RGB')).copy(); h, w = old.shape[:2]
X, Z = np.meshgrid(a['x0'] + (np.arange(w) + .5) * M, a['z0'] + (np.arange(h) + .5) * M)
best = np.full(X.shape, np.inf); side = np.zeros(X.shape); wide = np.zeros(X.shape)
for p, widths in survey():
    near = (X > p[:, 0].min() - REACH) & (X < p[:, 0].max() + REACH) & (Z > p[:, 1].min() - REACH) & (Z < p[:, 1].max() + REACH); q = np.stack([X[near], Z[near]], 1); d = np.full(len(q), np.inf); s = np.zeros(len(q)); g = np.zeros(len(q))
    for i in range(len(p) - 1):
        u = p[i + 1] - p[i]; L = u @ u
        if L == 0: continue
        r = q - p[i]; t = r @ u / L; k = np.clip(t, 0, 1); off = r - k[:, None] * u; e = np.hypot(*off.T); past = (i == 0) & (t < 0) | (i == len(p) - 2) & (t > 1)  # beyond the survey's end the map holds
        cross = u[0] * r[:, 1] - u[1] * r[:, 0]; closer = e < d - 1e-9; tie = np.abs(e - d) <= 1e-9
        # at a corner two pieces are equally near: the one seen more squarely says which side
        square = np.abs(cross) / np.sqrt(L); pick = closer | tie & (square > np.abs(s)); d[pick] = e[pick]; s[pick] = (np.sign(cross) * square)[pick]; g[pick] = (widths[i] + (widths[i + 1] - widths[i]) * k)[pick]; d[pick & past] += 1e-6; s[pick & past] = np.nan
    b = best[near]; n = d < b; b[n] = d[n]; best[near] = b; v = side[near]; v[n] = s[n]; side[near] = v; v = wide[near]; v[n] = g[n]; wide[near] = v
known = (best < REACH - 1) & np.isfinite(side) & (side != 0); sea = np.sign(np.nan_to_num(side)) * np.minimum(best, REACH)  # right of the way travelled, z running south, is water
red = np.where(known, np.clip(128 + sea * 2, 0, 255), old[..., 0]); agree = ((red > 128) == (old[..., 0] > 128))[known].mean()
from PIL import ImageDraw, ImageFilter
pic = Image.new('L', (w * 4, h * 4)); pen = ImageDraw.Draw(pic)  # the salt marsh south of the runways
for ring in json.load(open(f'{ground.FLIGHTLINE}/airports/sfo/shoreline-detail.json'))['marsh']: q = ground.ours(np.array(ring, float)); pen.polygon([((x - a['x0']) / M * 4, (z - a['z0']) / M * 4) for x, z in q], fill=255); print('marsh', q.min(0).round(), q.max(0).round())
marsh = np.asarray(pic.resize((w, h), Image.BOX))
out = np.stack([red, np.where(known, np.clip(wide * WIDTH, 0, 255), 0), marsh], -1).round().astype(np.uint8)
print('known', known.sum(), 'pixels; as the map had it', round(float(agree) * 100, 1), '%; bank', np.percentile(wide[known], [5, 50, 95]).round(1))
if len(sys.argv) > 1: Image.fromarray(np.where((out[..., :1] > 128), np.uint8([40, 70, 110]), np.uint8([200, 190, 160])) + (out[..., 1:2] // 5) * np.uint8([1, 0, 0])).crop((int((-1000 - a['x0']) / M), int((-1700 - a['z0']) / M), int((4100 - a['x0']) / M), int((2300 - a['z0']) / M))).resize((1275, 1000), 0).save(sys.argv[1])
else:
    Image.fromarray(out).save(path, lossless=True, method=6); print(os.path.getsize(path) // 1000, 'KB')
    # the ground's own corners: under the water beyond the line, up on the field behind the bank
    from scipy.ndimage import map_coordinates
    file = f'{WORLD}/land.bin'; b = open(file, 'rb').read(); nx, nz = np.frombuffer(b, '<i4', 2); xs = np.frombuffer(b, '<f4', nx, 8); zs = np.frombuffer(b, '<f4', nz, 8 + nx * 4); at = 8 + (nx + nz) * 4; hs = np.frombuffer(b, '<i2', nx * nz, at).reshape(nz, nx) / 10
    GX, GZ = np.meshgrid(xs, zs); where = [(GZ - a['z0']) / M - .5, (GX - a['x0']) / M - .5]; take = lambda v: map_coordinates(v.astype(float), where, order=1, mode='constant')
    sure = take(known) > .99; far = take(np.where(known, sea, 0)); bank = take(np.where(known, wide, 0)); up = np.clip(-far / (bank + 4), 0, 1); high = np.where(hs > -3, hs, 0); new = np.where(sure, np.where(far > 0, -4.6, -4.6 + (high + 4.6) * up), hs)
    open(file, 'wb').write(b[:at] + np.round(new * 10).astype('<i2').tobytes()); print('corners moved', int((np.abs(new - hs) > .2).sum()))
    soft = lambda q: marsh[int((q[1] - a['z0']) / M), int((q[0] - a['x0']) / M)] > 40 or marsh[int((q[1] - a['z0']) / M), int((q[0] - 12 - a['x0']) / M)] > 40  # no rock before the marsh
    # the bank itself, for the game to lay boulders on: x, z and width, three numbers a point
    things = f'{WORLD}/things.json'; t = json.load(open(things)); t['banks'] = [[round(float(v), 1) for q, w in zip(p, widths) for v in (*q, 0 if soft(q) else w)] for p, widths in survey()]; json.dump(t, open(things, 'w'), separators=(',', ':')); print(sum(map(len, t['banks'])) // 3, 'points of bank')
