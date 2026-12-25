"""public/world-atl/field.webp and wear.webp: what Atlanta's ground is made of. The Flightline model has the outlines of its paving; the public aerial photograph tells the pale
concrete from the asphalt along its edges, and how dark either is. The same two pictures as surfaces.py makes for San Francisco (its first lines say what they hold).
Usage: AIRPORT=katl FLIGHTLINE= GROUND= surfaces_photo.py <folder of downloaded pictures, with lines.json> [debug.png]   (after structures.py)"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from ground import AREA, DATA, RECT, WORLD as OUT, pieces
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
X0, Z0, W, H = RECT; K, STEP = 2, 2; HAZE, SHOULDER, WIDEST = .15, 13, 14.5
X, Z = np.meshgrid(np.arange(W) + X0 + .5, np.arange(H) + Z0 + .5); mx, my, _, _ = merc(X, Z); big, left, top, res = mosaic('near', 'rgb', 3)
def light_at(mx, my): return np.maximum((np.mean([nd.map_coordinates(big[..., k], [(top - my) / res - .5, (mx - left) / res - .5], order=1, mode='nearest', output=np.float32) for k in range(3)], 0) / 255) ** 2.2 - HAZE, .01)
light = light_at(mx, my)
def drawn(names, k, sub='pavement'):
    im = Image.new('1', (W * k, H * k), 0); d = ImageDraw.Draw(im)
    for m, at, y, ix, c in pieces(sub):
        if m in names:
            t = (at[ix] - [X0, Z0]) * k; on = (t[..., 0].max(1) > 0) & (t[..., 0].min(1) < W * k) & (t[..., 1].max(1) > 0) & (t[..., 1].min(1) < H * k)
            for q in t[on].reshape(-1, 6).tolist(): d.polygon(q, fill=1)
    return np.array(im)
ALL = ('asphalt_taxiway', 'asphalt_apron', 'concrete_apron', 'asphalt_runway'); paved2 = drawn(ALL, K); paved = drawn(ALL, 1); strip = drawn(('asphalt_runway',), 1); ramp = drawn(('asphalt_apron', 'concrete_apron'), 1)
tall = np.zeros((H, W), bool); roofs = np.array(Image.open(DATA + '/tall.png')); dx, dz = X0 - AREA[0], Z0 - AREA[1]; part = roofs[dz:dz + H, dx:dx + W]; tall[:part.shape[0], :part.shape[1]] = part
# asphalt laid between the outlines since the survey: dark and blue-grey where grass would be green, touching the paving and out of every building's shade
ink = [nd.gaussian_filter(nd.map_coordinates(big[..., k], [(top - my) / res - .5, (mx - left) / res - .5], order=1, mode='nearest', output=np.float32), 1.5) for k in (0, 1, 2)]
fresh = ~paved & (ink[2] > ink[1] - 1) & (ink[2] > ink[0] + 4) & (light < .55 * float(np.median(light[paved]))) & (nd.distance_transform_edt(~tall) > 45); fresh = nd.binary_opening(fresh, iterations=4); fresh = nd.binary_dilation(fresh, iterations=5) & ~paved
lab, n = nd.label(fresh | nd.binary_dilation(paved, iterations=2) & fresh); size = np.bincount(lab.ravel()); touch = np.bincount(lab[nd.binary_dilation(paved, iterations=2)], minlength=n + 1) > 20; thick = nd.maximum(nd.distance_transform_edt(fresh), lab, np.arange(n + 1)); print('thick', [(round(float(X[lab == i].mean())), round(float(Z[lab == i].mean())), round(float(thick[i]), 1)) for i in np.flatnonzero((size > 400) & (size < 9000) & touch) if i]); good = (size > 400) & (size < 9000) & touch & (thick > 8); good[0] = False; fresh &= good[lab]
print('laid since the survey', [(round(float(X[lab == i].mean())), round(float(Z[lab == i].mean())), int(size[i])) for i in np.flatnonzero(good)]); paved |= fresh; paved2 |= fresh.repeat(K, 0).repeat(K, 1)
def broad(v, r=6):  # a wide middle value: no planes, no lines, no cars
    s = v[:H // 4 * 4, :W // 4 * 4].reshape(H // 4, 4, W // 4, 4); return np.array(Image.fromarray(nd.median_filter(np.median(s, axis=(1, 3)), 2 * r + 1).astype(np.float32)).resize((W, H), Image.BILINEAR))
fill = nd.distance_transform_edt(~(paved & ~tall), return_indices=True)[1]; own = light[fill[0], fill[1]]  # what lies beside the paving has no say in it
near5 = nd.median_filter(own, 5); wide = broad(own); plain = float(np.median(near5[paved & ~strip & ~ramp])); print('plain', round(plain, 3))
# the edges: a dark band beside the grass, and whole dark fields between taxiways
grass = ~paved & ~nd.binary_dilation(tall, iterations=3); grass = nd.binary_opening(grass, iterations=5); edge = nd.distance_transform_edt(~grass); far = nd.distance_transform_edt(~nd.binary_dilation(tall, iterations=2))
tar = paved & ~strip & ((edge < SHOULDER) & (near5 < .86 * plain) | (near5 < .5 * plain) & (far > 45) & ~ramp | fresh)
# where a line is painted along the edge, the shoulder is what lies outside it: walk in from the grass to the first line
turf = ~paved2 & ~nd.binary_dilation(tall, iterations=3).repeat(K, 0).repeat(K, 1); turf = nd.binary_opening(turf, iterations=3); deep, (gz, gx) = nd.distance_transform_edt(~turf, return_indices=True)
ink2 = nd.binary_dilation(drawn(('paint_yellow',), K, 'markings') | drawn(('paint_white',), K, 'markings') & nd.binary_dilation(strip, iterations=3).repeat(K, 0).repeat(K, 1))
band = paved2 & (deep > 0) & (deep < WIDEST * K); bz, bx = np.nonzero(band); oz, ox = gz[bz, bx], gx[bz, bx]; d_ = deep[bz, bx]; uz, ux = (bz - oz) / d_, (bx - ox) / d_; first = np.full(len(bz), np.inf)
for step in range(int(WIDEST * K), 3 * K, -1):
    hit = ink2[np.clip((oz + uz * step).round().astype(int), 0, H * K - 1), np.clip((ox + ux * step).round().astype(int), 0, W * K - 1)]; first[hit] = step
known, inside = np.zeros((H * K, W * K), bool), np.zeros((H * K, W * K), bool); known[bz, bx] = np.isfinite(first); inside[bz, bx] = d_ < first; vote = nd.uniform_filter(inside.astype(np.float32), 5) / np.maximum(nd.uniform_filter(known.astype(np.float32), 5), 1e-6)
known1 = known[::K, ::K]; tar = np.where(known1 & (vote[::K, ::K] > .5), True, np.where(known1 & (near5 > .5 * plain), False, tar)) & paved & ~strip; print('edges by their lines', int(known1.sum()), 'm2, shoulder', int((known1 & tar).sum()))
# without a line the photograph alone leaves a ragged edge: there the shoulder is as wide as it is on average for some way along it; and by the buildings what is dark is shade and dirt
near_ = paved & ~strip & (edge < SHOULDER); some = lambda m: nd.gaussian_filter(m.astype(np.float32), 14); share = np.where(near_, some(near_ & tar) / np.maximum(some(near_), 1e-4), 0)
tar = np.where(near_ & ~known1, (share > .2) & (edge < SHOULDER * np.minimum(share * 1.05, 1)), tar) & ~(ramp & ~known1 & (far < 70))
tar = nd.median_filter(tar.astype(np.uint8), 7).astype(bool) & paved & ~strip; lab, n = nd.label(tar); tar &= np.bincount(lab.ravel())[lab] > 200
lab, n = nd.label(paved & ~strip & ~tar); size = np.bincount(lab.ravel()); rim = nd.binary_dilation(tar, iterations=2) & (lab > 0); hemmed = np.bincount(lab[rim], minlength=n + 1) / np.maximum(np.bincount(lab[(nd.binary_dilation(lab == 0, iterations=2)) & (lab > 0)], minlength=n + 1), 1)
fill_ = (size < 260) | (size < 3500) & (hemmed > .7); fill_[0] = False; tar |= fill_[lab]
# whole fields of asphalt between taxiways: dark over any wide view of them, whatever lines and signs are painted there, and mostly found already
dim = broad(own, 1) / plain; open_ = paved & ~strip & ~ramp & (far > 45); field_ = nd.binary_opening(open_ & (dim < .74), iterations=6); lab, n = nd.label(field_); size = np.bincount(lab.ravel(), minlength=n + 1); had = np.bincount(lab.ravel(), weights=tar.ravel(), minlength=n + 1)
good = (size > 1000) & (had > .5 * size) & (nd.maximum(nd.distance_transform_edt(field_), lab, np.arange(n + 1)) > 12); good[0] = False; print('dark fields', [(round(float(X[lab == i].mean())), round(float(Z[lab == i].mean())), int(size[i]), round(float(had[i] / size[i]), 2)) for i in np.flatnonzero(good)])
body = good[lab]; zone = nd.binary_dilation(body, iterations=16) & open_; tar = np.where(zone, nd.gaussian_filter(nd.binary_closing(tar | body, iterations=8).astype(np.float32), 2.6) > .5, tar) & paved; known &= ~zone.repeat(K, 0).repeat(K, 1)
tar &= ~((X > 1572) & (X < 1900) & (Z > 780) & (Z < 1125))  # the yard behind the tower: shade of the terminal and the car park
tar2 = tar.repeat(K, 0).repeat(K, 1).astype(np.float32); fine = known & (tar.repeat(K, 0).repeat(K, 1) == (vote > .5)); tar2[fine] = np.clip(vote[fine], 0, 1); tar2 = nd.gaussian_filter(tar2, 2.4) > .5; slab2 = paved2 & ~tar2
# how light each piece is against plain concrete; where planes stood and buildings threw their shade, only the broad run of it
stop = np.ones((H, W), bool)
for g in json.load(open(DATA + '/network.json'))['stands'].values(): stop[min(H - 1, max(0, int(g['stop'][1] - Z0))), min(W - 1, max(0, int(g['stop'][0] - X0)))] = False
calm = np.clip((np.minimum(nd.distance_transform_edt(stop) - 40, far - 28)) / 24, 0, 1) * ~ramp; v = near5 / plain; b = np.clip(wide / plain, .86, 1.08)
v = np.where(v > np.maximum(b, 1) * 1.08, b, v); v = v * calm + b * (1 - calm); v = np.where(tar, 1 + (np.clip(nd.gaussian_filter(np.where(tar, near5, np.nan_to_num(np.nanmedian(np.where(tar, near5, np.nan)))), 3) / float(np.median(near5[tar])), .35, 1.7) - 1) * .55, np.clip(v, .5, 1.15))
gone = ~tar & nd.binary_dilation(tar, iterations=3) & (v < .9); v[gone] = b[gone]  # no dark rim on the concrete beside a dark edge
# the runways: along each, the middle value of every lane, so that the rubber stays and the paint goes
for r in json.load(open(os.environ['GROUND'] + '/vectors.json'))['runways']:
    from ground import ours
    a, c = (ours(np.array(e['pavement_end'])[[0, 2]]) for e in r['ends']); L = float(np.hypot(*(c - a))); u = (c - a) / L; s, t = np.arange(0, L), np.arange(-23, 23.1, 1.)
    PX, PZ = a[0] + u[0] * s[None] - u[1] * t[:, None], a[1] + u[1] * s[None] + u[0] * t[:, None]; q = merc(PX, PZ); lane = light_at(q[0], q[1]) / plain
    lane = nd.percentile_filter(lane[:, ::4], 35, size=(3, 31)); lane = nd.gaussian_filter(np.minimum(lane, lane[::-1] * 1.25), (.8, 2))
    S_, T_ = (X - a[0]) * u[0] + (Z - a[1]) * u[1], (Z - a[1]) * u[0] - (X - a[0]) * u[1]; on = (S_ >= 0) & (S_ < L) & (abs(T_) < 23.2); v[on] = np.clip(nd.map_coordinates(lane, [T_[on] + 23, S_[on] / 4], order=1, mode='nearest'), .16, 1.12); print(r['id'], round(L), 'darkest', round(float(lane.min()), 2), 'middle', round(float(np.median(lane)), 2))
tone = np.where(paved, v, 0); d, (iz, ix_) = nd.distance_transform_edt(~paved, return_indices=True); under = ~paved & (nd.binary_dilation(tall, iterations=6) & (d < 45) | (d < 2.5)); tone[under] = np.clip(v[iz, ix_][under], .8, 1.1)
beneath = under.repeat(K, 0).repeat(K, 1) & nd.binary_dilation(tall, iterations=6).repeat(K, 0).repeat(K, 1); paved2 |= beneath; slab2 |= beneath
about = nd.binary_dilation(tall, iterations=10).repeat(K, 0).repeat(K, 1); paved2 |= nd.binary_closing(paved2, iterations=6) & about; slab2 |= nd.binary_closing(slab2, iterations=6) & about & paved2  # no slits along the walls
lab, n = nd.label(paved2); paved2 &= np.bincount(lab.ravel())[lab] > 900 * K * K; slab2 &= paved2  # no crumbs in the grass
def signed2(m): return (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) / K
def small(a): return a.reshape(H // STEP, K * STEP, W // STEP, K * STEP).mean((1, 3))
reach = lambda m: np.clip(128 + small(signed2(m)) * 8, 0, 255)
field = np.stack([reach(paved2), reach(slab2), np.zeros((H // STEP, W // STEP))], -1); marks = json.load(open(CACHE + '/lines.json'))
def painted(polys):
    im = Image.new('1', (W * K, H * K), 0); d = ImageDraw.Draw(im)
    for l in polys: d.line([((x - X0) * K, (z - Z0) * K) for x, z in l], fill=1, width=1)
    return np.clip(small(nd.distance_transform_edt(~np.array(im)) / K) / 6 * 255, 0, 255)
half = tone.reshape(H // STEP, STEP, W // STEP, STEP).mean((1, 3)) * 128
wear = np.stack([painted(marks['taxi']), painted(marks['stands']), (np.clip(half, 0, 252) / 4).round() * 4], -1)
for name, a in (('field', field), ('wear', wear)):
    Image.fromarray(a.round().astype(np.uint8)).save(f'{OUT}/{name}.webp', lossless=True, quality=100, method=6); print(name, a.shape, os.path.getsize(f'{OUT}/{name}.webp') // 1000, 'KB')
if len(sys.argv) > 2: Image.fromarray(np.stack([field[..., 0], field[..., 1], wear[..., 2]], -1).astype(np.uint8)).save(sys.argv[2])
