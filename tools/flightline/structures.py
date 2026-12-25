"""The airport's buildings from the Flightline model, for the browser: public/world-*/roofs.webp and, by way of pack.mjs, buildings.bin (after rails.py).
Every loose part is sized, so that a far building is drawn without its handrails. Positions are 1/64 m from the middle of a tile of about 512 m.
Usage: AIRPORT= FLIGHTLINE= BUILT=<its data/build/SFO or ATL> structures.py <folder for the raw arrays>   (needs numpy, scipy, shapely, Pillow)"""
import glob, io, json, os, struct, sys
import numpy as np, shapely
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from ground import AREA, ATL, CACHE, DATA, FLIGHTLINE, KINDS, TURN, WIDE, WORLD, ours
BUILT = os.environ['BUILT']; OUT = sys.argv[1]
TILE, STEP = 512, 64
SIZES = (2.4, .8, .25)  # a part's width in metres: which of four runs it goes in
# material -> (which program, its number there); the numbers are read by src/render/structures.ts
SOLID = ['metal_white', 'metal_dark', 'jetbridge_metal', 'concrete_structure', 'roof_metal', 'rail', 'deck_road', 'paint_white', 'paint_red', 'paint_yellow', 'lamp_glow', 'roof_solar', 'roof_membrane', 'sign_green', 'tower_shell']
WALL = ['facade_glass', 'facade_hall', 'facade_terminal', 'facade_panel', 'facade_concrete', 'facade_hangar', 'facade_metal', 'facade_frosted', 'facade_brick', 'glass_tower', 'roof_glass']
WHERE = {**{m: (0, i) for i, m in enumerate(SOLID)}, **{m: (1, i) for i, m in enumerate(WALL)}, 'roof_fresh': (2, 0), 'roof_imagery': (2, 0)}

def load(path):
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); body = raw[28 + n:]
    def read(i):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; dt = np.dtype(KINDS[a['componentType']]); k = WIDE[a['type']]
        return np.frombuffer(body, dt, count=a['count'] * k, offset=v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], k)
    pic = [Image.open(io.BytesIO(body[(v := doc['bufferViews'][im['bufferView']]).get('byteOffset', 0):][:v['byteLength']])).convert('RGB') for im in doc.get('images', [])]
    return doc, read, pic

# ---- heights: from above the sea to above the game's ground, by the lie of the land around
g = np.load(FLIGHTLINE + CACHE + '/ground_2m.npz'); LOW = gaussian_filter(np.nan_to_num(g['heights'][::4, ::4].astype(float), nan=0.), 8)
def level(p):  # p in Flightline's own frame
    c = np.clip(((p - g['origin']) / 8), 0, np.array(LOW.shape[::-1]) - 2); i = c.astype(int); f = c - i; at = lambda a, b: LOW[i[:, 1] + b, i[:, 0] + a]
    return (at(0, 0) * (1 - f[:, 0]) + at(1, 0) * f[:, 0]) * (1 - f[:, 1]) + (at(0, 1) * (1 - f[:, 0]) + at(1, 1) * f[:, 0]) * f[:, 1]
b = open(WORLD + '/land.bin', 'rb').read(); nx, nz = struct.unpack('<ii', b[:8]); xs = np.frombuffer(b, '<f4', nx, 8); zs = np.frombuffer(b, '<f4', nz, 8 + nx * 4); hs = np.frombuffer(b, '<i2', nx * nz, 8 + nx * 4 + nz * 4).reshape(nz, nx) / 10
def land(q):
    i = np.clip(np.searchsorted(xs, q[:, 0]) - 1, 0, nx - 2); j = np.clip(np.searchsorted(zs, q[:, 1]) - 1, 0, nz - 2); u = (q[:, 0] - xs[i]) / (xs[i + 1] - xs[i]); v = (q[:, 1] - zs[j]) / (zs[j + 1] - zs[j])
    return (hs[j, i] * (1 - u) + hs[j, i + 1] * u) * (1 - v) + (hs[j + 1, i] * (1 - u) + hs[j + 1, i + 1] * u) * v

def there(p): p = np.asarray(p, float).reshape(-1, 3); q = ours(p[:, [0, 2]]); return np.stack([q[:, 0], p[:, 1] - level(p[:, [0, 2]]) + land(q), q[:, 1]], 1)
stalls = json.load(open(BUILT + '/vectors.json'))['parking_stalls']; BAYS = there([s['pos'] for s in stalls]) if stalls else np.zeros((0, 3))

# ---- the roofs' pictures, half size, on one sheet
BRIDGES = '2-3 3-3 4-3 5-3' if ATL else '1-3 1-4 2-2 2-3 2-4 3-2 3-3 3-4'  # the raised roads round the terminals
SKIP = ('ring', 'pylons'); files = [f for f in sorted(glob.glob(BUILT + '/buildings/*.glb')) if not os.path.basename(f).startswith(SKIP)] + [f'{BUILT}/bridges/{n}.glb' for n in BRIDGES.split()]
docs = {f: load(f) for f in files}; sheet, spots, x, y, tall = Image.new('RGB', (4096, 4096)), {}, 0, 0, 0
for f in sorted(files, key=lambda f: -docs[f][2][0].size[1] if docs[f][2] else 0):
    if not docs[f][2]: continue
    im = docs[f][2][0]; w, h = (max(4, s // 2) for s in im.size)
    if x + w > 4096: x, y, tall = 0, y + tall + 4, 0
    sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y)); spots[f] = (x, y, w, h); x += w + 4; tall = max(tall, h)
high = (y + tall + 3) // 4 * 4; sheet.crop((0, 0, 4096, high)).save(WORLD + '/roofs.webp', quality=70, method=6)

# Atlanta's survey has no bays; its garages are mapped, and what their roofs' pictures show is parked cars
GARAGES = []
if ATL:
    sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); from osm_frame import Frame, load as mapped
    els = mapped('airfield'); F = Frame(els); GARAGES = [shapely.Polygon([F(q['lat'], q['lon']) for q in e['geometry']]).buffer(0) for e in els if e.get('tags', {}).get('parking') == 'multi-storey' and len(e.get('geometry', [])) > 3]

# ---- parts
cells = {}; TALL = np.zeros((AREA[3] - AREA[1], AREA[2] - AREA[0]))  # the highest thing over every square metre
def width(at, part, n):
    """Every part's second widest measure, along its own axes."""
    c = np.stack([np.bincount(part, at[:, k], n) for k in range(3)], 1) / np.bincount(part, minlength=n)[:, None]; d = at - c[part]
    m = np.stack([np.bincount(part, d[:, i] * d[:, j], n) for i in range(3) for j in range(3)], 1).reshape(n, 3, 3); axes = np.linalg.eigh(m)[1]
    along = np.einsum('nk,nkj->nj', d, axes[part]); lo = np.full((n, 3), 1e9); hi = -lo; np.minimum.at(lo, part, along); np.maximum.at(hi, part, along)
    return np.sort(hi - lo, 1)[:, 1], c
def along(p, gap=1.): p = np.array(p).reshape(-1, 3); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]); f = np.arange(0, s[-1], gap); return np.stack([np.interp(f, s, p[:, k]) for k in (0, 1)], 1)
TRACKS = {'mover': [{'p': [0, 0, 0, 1, 0, 0]}], 'tracks': [{'p': [0, 0, 0, 1, 0, 0]}]} if ATL else json.load(open(WORLD + '/rails.json')); RUN = cKDTree(np.concatenate([along(r['p']) for r in TRACKS['mover']])); RAILS = cKDTree(np.concatenate([along(r['p']) for r in TRACKS['tracks']])); DECKS = json.load(open(BUILT + '/vectors.json'))['deck_roads']
LANES = cKDTree(np.concatenate([along(there(d['path'])[:, [0, 2, 1]]) for d in DECKS])); HALF = np.concatenate([np.full(len(along(there(d['path'])[:, [0, 2, 1]])), d['width'] / 2) for d in DECKS])
def road(pos, part, n):
    """Which parts of a bridge belong to a road: near its line and not to the railways, whose decks src/render/viaducts.ts draws."""
    far, i = LANES.query(pos[:, [0, 2]]); by = np.bincount(part, far < HALF[i] + 2.6, n) / np.bincount(part, minlength=n); rail = np.bincount(part, RAILS.query(pos[:, [0, 2]])[0] < 3.4, n) / np.bincount(part, minlength=n); return (by > .5) & (rail < .8)
STREET = {'gantries': [{'from': [9e5, 0], 'to': [9e5, 1]}], 'fans': {'at': [[9e5, 0]]}} if ATL else json.load(open(FLIGHTLINE + '/airports/sfo.structures.json'))['streets']; two = lambda *p: ours(np.array(p, float))  # sign gantries and fans; the game plants street lamps of its own
OVERHEAD = shapely.union_all([shapely.LineString(two(g['from'], g['to'])).buffer(2.2) for g in STREET['gantries']] + [shapely.Point(two(p)[0]).buffer(5) for p in STREET['fans']['at']])
GONE = [] if ATL else [(-45, 590, 90, 700)]  # a scrap left standing of a shed pulled down since
count = 0; DICE = np.random.default_rng(7)
for f in files:
    doc, read, _ = docs[f]; name = os.path.basename(f)[:-4]
    for node in doc['nodes']:
        for p in doc['meshes'][node['mesh']]['primitives']:
            m = doc['materials'][p['material']]['name']
            if name == 'streets' and m == 'lamp_glow': continue
            if '/bridges/' in f and m in ('rail', 'ground_street'): continue
            if m not in WHERE: print('left out', m, name); continue
            group, kind = WHERE[m]; a = p['attributes']; at, ix = read(a['POSITION']).astype(float), read(p['indices']).reshape(-1, 3).astype(int); uv = read(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(at), 2))
            if 'NORMAL' in a: no = read(a['NORMAL']).astype(float)
            else: at, uv = at[ix.ravel()], uv[ix.ravel()]; ix = np.arange(len(at)).reshape(-1, 3); face = np.cross(at[1::3] - at[::3], at[2::3] - at[::3]); no = np.repeat(face / np.maximum(np.linalg.norm(face, axis=1), 1e-9)[:, None], 3, 0)
            q = ours(at[:, [0, 2]]); pos = np.stack([q[:, 0], at[:, 1] - level(at[:, [0, 2]]) + land(q), q[:, 1]], 1); turned = np.concatenate([no[:, [0, 2]] @ TURN.T, no[:, 1:2]], 1)[:, [0, 2, 1]]
            _, weld = np.unique(np.round(at, 2), axis=0, return_inverse=True); weld = weld.ravel(); n = weld.max() + 1; e = weld[ix]
            part = connected_components(coo_matrix((np.ones(len(ix) * 2), (e[:, [0, 1]].ravel(), e[:, [1, 2]].ravel())), (n, n)), False)[1][weld]; k = part.max() + 1; wide, mid = width(pos, part, k)
            if group == 2: X, Y, W, H = spots[f]; uv = np.stack([(X + .5 + uv[:, 0] * (W - 1)) / 4096, (Y + .5 + uv[:, 1] * (H - 1)) / high], 1) * 65535 - 32768
            else:
                uv = uv * 32
                if group == 0: uv[:] = 0
                else: wall = connected_components(coo_matrix((np.ones(len(ix) * 2), (ix[:, [0, 1]].ravel(), ix[:, [1, 2]].ravel())), (len(at), len(at))), False)[1]; first = np.full(len(at), 1e9); np.minimum.at(first, wall, uv[:, 0]); uv[:, 0] -= (np.floor(first / 32 / 72) * 72 * 32)[wall]  # walls repeat every 72 m
                assert abs(uv).max() < 32767, (name, m, abs(uv).max() / 32)
            size = np.digitize(-wide, [-s for s in SIZES]) if group != 2 else np.zeros(k, int)
            if '/bridges/' in f:
                own = np.ones(k, bool) if ATL else road(pos, part, k); own |= (m in ('metal_white', 'facade_glass', 'roof_metal')) & (np.bincount(part, RAILS.query(pos[:, [0, 2]])[0], k) / np.bincount(part, minlength=k) > 5); mid[~own] = 1e6; print(name, m, int(own[part[ix[:, 0]]].sum()), 'of', len(ix), 'triangles')
            if name == 'streets': size = np.minimum(size, 2); mid[shapely.distance(OVERHEAD, shapely.points(mid[:, [0, 2]])) > 0] = 1e6
            if name not in ('equipment', 'streets') and '/bridges/' not in f:
                tri = pos[ix[size[part[ix[:, 0]]] == 0]]; n = np.ceil(np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) * 1.5).astype(int) + 1; t = np.repeat(np.arange(len(tri)), n); r = np.sqrt(DICE.random(len(t))); w = DICE.random(len(t))
                at3 = tri[t, 0] * (1 - r)[:, None] + tri[t, 1] * (r * (1 - w))[:, None] + tri[t, 2] * (r * w)[:, None]; i = np.floor(at3[:, [0, 2]] - AREA[:2]).astype(int); on = (i >= 0).all(1) & (i[:, 0] < TALL.shape[1]) & (i[:, 1] < TALL.shape[0]); np.maximum.at(TALL, (i[on, 1], i[on, 0]), at3[on, 1])
            made = np.full(len(pos), SOLID.index('tower_shell') if name == 'tower' and m == 'metal_white' else kind)
            if m == 'metal_white' and 'COLOR_0' in a and len(pos) == len(read(a['COLOR_0'])):  # masts in bands of red and white
                coat = read(a['COLOR_0']).astype(int); made[coat[:, 0] > coat[:, 2] + 90] = SOLID.index('paint_red'); made[coat.min(1) > 225] = SOLID.index('paint_white'); made[coat[:, 1] > coat[:, 0] * 3 + 9] = SOLID.index('sign_green')
            if group == 2:  # a roof with bays on it is a car park's deck: 1
                lo = np.full((k, 3), 1e9); hi = -lo; np.minimum.at(lo, part, pos); np.maximum.at(hi, part, pos)
                if ATL: held = [any(shapely.box(lo[j, 0], lo[j, 2], hi[j, 0], hi[j, 2]).intersection(g).area > 300 and g.buffer(4).contains(shapely.box(lo[j, 0], lo[j, 2], hi[j, 0], hi[j, 2])) for g in GARAGES) for j in range(k)]
                else: held = [((BAYS > lo[j] - 1.5) & (BAYS < hi[j] + 1.5)).all(1).sum() > 5 for j in range(k)]; made = np.array(held)[part].astype(int)
            for x0, z0, x1, z1 in GONE: mid[(mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 2] > z0) & (mid[:, 2] < z1)] = 1e6
            if name == 'airtrain-parked': mid[RUN.query(mid[:, [0, 2]])[0] < 2.2] = 1e6  # the trains that stand on the line itself run now: src/render/trains.ts
            tile = np.floor(mid[:, [0, 2]] / TILE).astype(int); own = part[ix[:, 0]]
            keep = (mid[:, 0] > (-2620 if ATL and '/bridges/' in f else AREA[0])) & (mid[:, 0] < AREA[2]) & (mid[:, 2] > AREA[1]) & (mid[:, 2] < AREA[3])
            for t in np.unique(tile[keep], axis=0):
                sel = keep[own] & (tile[own] == t).all(1)
                if sel.any(): cells.setdefault((int(t[0]), int(t[1]), group, name == 'tower'), []).append((pos, turned, uv, made, ix[sel], size[own[sel]])); count += int(sel.sum())

for yard in GARAGES:  # four of them are not in the survey: open floors with a parapet, and a deck on top
    x0, z0, x1, z1 = (int(v) for v in yard.bounds); X, Z = np.meshgrid(np.arange(x0, x1) + .5, np.arange(z0, z1) + .5); on = shapely.contains_xy(yard, X, Z)
    if np.median(TALL[z0 - AREA[1]:z1 - AREA[1], x0 - AREA[0]:x1 - AREA[0]][on]) > 3: continue
    ring = np.array(shapely.geometry.polygon.orient(yard.simplify(.3), 1).exterior.coords); low = float(land(np.array([yard.centroid.coords[0]]))[0]); top = low + 12.8; at, no, uv, ix = [], [], [], []; s = 0
    for a, b in zip(ring, ring[1:]):
        L = np.hypot(*(b - a)); n = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L]; i = len(at)
        at += [[a[0], low - 1, a[1]], [b[0], low - 1, b[1]], [b[0], top + 1.1, b[1]], [a[0], top + 1.1, a[1]]]; no += [n] * 4; uv += [[s, -1], [s + L, -1], [s + L, 13.9], [s, 13.9]]; ix += [[i, i + 2, i + 1], [i, i + 3, i + 2], [i, i + 1, i + 2], [i, i + 2, i + 3]]; s = (s + L) % 72
    cell = tuple(int(v) for v in np.floor(np.array(yard.centroid.coords[0]) / TILE)); at, no, uv, ix = np.array(at), np.array(no, float), np.array(uv) * 32, np.array(ix)
    cells.setdefault((*cell, 1, False), []).append((at, no, uv, np.full(len(at), WALL.index('facade_concrete')), ix, np.zeros(len(ix), int)))
    t3 = [np.array(t.exterior.coords)[:3] for t in shapely.constrained_delaunay_triangles(shapely.Polygon(ring)).geoms]; flat = np.concatenate(t3); at = np.stack([flat[:, 0], np.full(len(flat), top), flat[:, 1]], 1); ix = np.arange(len(at)).reshape(-1, 3)
    e = np.cross(at[ix[:, 1]] - at[ix[:, 0]], at[ix[:, 2]] - at[ix[:, 0]])[:, 1] < 0; ix[e] = ix[e][:, ::-1]
    cells.setdefault((*cell, 2, False), []).append((at, np.tile([0., 1., 0.], (len(at), 1)), np.zeros((len(at), 2)), np.ones(len(at), int), ix, np.zeros(len(ix), int)))
    TALL[z0 - AREA[1]:z1 - AREA[1], x0 - AREA[0]:x1 - AREA[0]][on] = top; print('garage put up at', [x0, z0], 'on', round(low, 1))
Image.fromarray((TALL > 2.5).astype(np.uint8) * 255).convert('1').save(DATA + '/tall.png', optimize=True)
# ---- pack
os.makedirs(OUT, exist_ok=True); index, blob = [], bytearray(); verts = 0
for (tx, tz, group, tower), parts in sorted(cells.items()):
    V, I, Z = [], [], []; base = 0; ends = np.concatenate([q[np.unique(i)] for q, _, _, _, i, _ in parts]); o = np.round((ends.min(0) + ends.max(0)) / 2) * [1, 0, 1]
    for pos, no, uv, kind, ix, size in parts:
        used, new = np.unique(ix, return_inverse=True); xyz = np.round((pos[used] - o) * STEP); assert abs(xyz).max() < 32767, (tx, tz, abs(xyz).max() / STEP)
        row = np.concatenate([xyz, kind[used][:, None], np.round(no[used] * 127) , np.zeros((len(used), 1)), np.round(uv[used])], 1).astype('<i4'); V.append(row); I.append(new.reshape(-1, 3) + base); Z.append(size); base += len(used)
    V, I, Z = np.concatenate(V), np.concatenate(I), np.concatenate(Z); V, back = np.unique(V, axis=0, return_inverse=True); I = back.ravel()[I]
    ok = (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2]); I, Z = I[ok], Z[ok]; order = np.argsort(Z, kind='stable'); I, Z = I[order], Z[order]
    raw = V[:, :4].astype('<i2').tobytes(), V[:, 4:8].astype('i1').tobytes(), V[:, 8:].astype('<i2').tobytes(), I.astype('<u4').tobytes()
    index.append({'x': o[0], 'z': o[2], 'group': group, 'tower': bool(tower), 'corners': len(V), 'runs': [int((Z == s).sum()) * 3 for s in range(4)], 'low': (V[:, :3].min(0) / STEP).tolist(), 'high': (V[:, :3].max(0) / STEP).tolist(), 'at': len(blob)}); blob += b''.join(raw); verts += len(V)
json.dump({'step': STEP, 'tiles': index}, open(OUT + '/index.json', 'w')); open(OUT + '/raw.bin', 'wb').write(blob)
print(count, 'triangles', verts, 'corners', len(index), 'pieces', len(blob) // 1000, 'KB raw; runs', np.sum([t['runs'] for t in index], 0) // 3, 'roofs', high, os.path.getsize(WORLD + '/roofs.webp') // 1000, 'KB')

# ---- what the rest of the game needs to know: how high each outline stands, which mapped blocks these stand in for, and the garage roofs' bays and lamps
def over(ring):
    p = shapely.Polygon(ring).buffer(0); x0, z0, x1, z1 = (int(v) for v in p.bounds); X, Z = np.meshgrid(np.arange(max(x0, AREA[0]), min(x1 + 1, AREA[2])) + .5, np.arange(max(z0, AREA[1]), min(z1 + 1, AREA[3])) + .5)
    if not X.size: return np.zeros(1)
    on = shapely.contains_xy(p, X, Z); return TALL[(Z[on] - AREA[1]).astype(int), (X[on] - AREA[0]).astype(int)] if on.any() else np.zeros(1)
f = DATA + '/terminals.json'; shapes = json.load(open(f))
for t in shapes:
    if t['kind'] in ('terminal', 'hangar', 'garage'): t['top'] = round(float(np.percentile(over(t['p']), 90)), 1); print(t['kind'], t['name'], t['top'])
json.dump(shapes, open(f, 'w'), separators=(',', ':'))
f = WORLD + '/things.json'; things = json.load(open(f)); gone = 0
for t in things['buildings']:
    t.pop('d', None); h = over(list(zip(t['p'][::2], t['p'][1::2]))); 
    if (h > 1.5).mean() > .4: t['d'] = 1; t['h'] = round(float(np.percentile(h[h > 1.5], 90)), 1); gone += 1
# a large block the survey has nothing for has been pulled down since it was mapped
size = lambda t: shapely.Polygon(list(zip(t['p'][::2], t['p'][1::2]))); field = shapely.box(-330, -1000, 3660, 1500) if not ATL else shapely.box(-900, -600, 3200, 2300); down = [t for t in things['buildings'] if 'd' not in t and size(t).area > 400 and field.contains(size(t).centroid)]
things['buildings'] = [t for t in things['buildings'] if t not in down]; print('pulled down', len(down))
json.dump(things, open(f, 'w'), separators=(',', ':')); print('mapped blocks with a model of their own', gone, 'of', len(things['buildings']))
near = lambda q: (q[:, 0] > AREA[0]) & (q[:, 0] < AREA[2]) & (q[:, 2] > AREA[1]) & (q[:, 2] < AREA[3])
q = BAYS; turn = np.radians(np.array([s['heading'] for s in stalls], float) - 90) + np.arctan2(TURN[1, 0], TURN[0, 0]); k = near(q)
lamps = np.zeros((0, 3)) if ATL else there(np.array(json.load(open(BUILT + '/night.json'))['lamps']['deck'], float) / 10); lamps = lamps[near(lamps)]
if ATL:  # bays in double rows along each garage, wherever its roof is level, and lamps down every other aisle
    rows, lamps = [], []
    for yard in GARAGES:
        c = np.array(yard.minimum_rotated_rectangle.exterior.coords); s = np.diff(c, axis=0)[:2]; n = np.linalg.norm(s, axis=1); u = s[n.argmax()] / n.max(); w = np.array([-u[1], u[0]]); L, W = n.max(), n.min(); o = np.array(yard.centroid.coords[0])
        flat = float(np.percentile(over(list(yard.exterior.coords)), 60)); roof = lambda p: TALL[int(p[1] - AREA[1]), int(p[0] - AREA[0])]; room = yard.buffer(-3); base = np.arctan2(w[1], w[0])
        if flat < 3: continue   # not in the survey: the game's own block stands there
        for m, b in enumerate(np.arange(-W / 2 + 9, W / 2 - 5, 18.3)):
            for a in np.arange(-L / 2 + 4, L / 2 - 4, 2.75):
                for side in (-1, 1):
                    p = o + u * a + w * (b + side * 6.2)
                    if room.contains(shapely.Point(p)) and abs(roof(p) - flat) < .7 and abs(roof(p + w * side * 2) - flat) < .7: rows.append([p[0] * 10, p[1] * 10, ((base + (side > 0) * np.pi) % (2 * np.pi)) * 100, roof(p) * 10])
            if m % 2 == 0: lamps += [[p[0], flat + 8, p[1]] for a in np.arange(-L / 2 + 16, L / 2 - 8, 32) if room.contains(shapely.Point(p := o + u * a + w * b))]
        print('garage', [round(v) for v in yard.bounds], 'roof at', round(flat, 1), len(rows), 'bays so far')
    lamps = np.array(lamps)
f = WORLD + '/lots.json'; lots = json.load(open(f)); print(int(k.sum()), 'bays', len(lamps), 'lamps'); lots['decks'] = np.round(np.stack([q[k, 0] * 10, q[k, 2] * 10, (turn[k] % (2 * np.pi)) * 100, q[k, 1] * 10], 1)).astype(int).ravel().tolist(); lots['decks'] = np.round(rows).astype(int).ravel().tolist() if ATL else lots['decks']; lots['lamps'] = np.round(lamps * 10).astype(int).ravel().tolist()
json.dump(lots, open(f, 'w'), separators=(',', ':'))
if not ATL:  # Atlanta's few are listed by hand; its ramps are lit from the roofs
    masts = np.array(json.load(open(BUILT + '/instances.json'))['mast_light'], float); q = there(masts[:, :3]); k = near(q) & (TALL[np.clip((q[:, 2] - AREA[1]).astype(int), 0, TALL.shape[0] - 1), np.clip((q[:, 0] - AREA[0]).astype(int), 0, TALL.shape[1] - 1)] < 30)
    json.dump([[round(x, 1), round(h, 1), round(z, 1)] for (x, _, z), h in zip(q[k].tolist(), masts[k, 3])], open(DATA + '/masts.json', 'w'), separators=(',', ':')); print(int(k.sum()), 'masts', np.percentile(masts[k, 3], [0, 25, 50, 75, 100]));

jets = json.load(open(BUILT + '/vectors.json'))['jet_bridges']; hub, cab = there([j['pivot'] for j in jets]), there([j['cab'] for j in jets]); face = np.array([j['facing'] for j in jets]) @ TURN.T
shell = [[], []]  # which are painted blue-green: by the coat of the walls nearest the hub
for f in sorted(glob.glob(BUILT + '/jetbridges/*.glb')):
    doc, read, _ = load(f)
    for p in (p for m in doc['meshes'] for p in m['primitives'] if doc['materials'][p['material']]['name'] == 'jetbridge_body'): shell[0].append(read(p['attributes']['POSITION'])[:, [0, 2]]); shell[1].append(read(p['attributes']['COLOR_0'])[:, :3].astype(int))
walls, coats = (np.concatenate(v) for v in shell); teal = [bool(np.median(coats[np.hypot(*(walls - (np.array(j['pivot']) + j['cab'])[[0, 2]] / 2).T) < 5][:, 0]) < 130) for j in jets]
json.dump([{'gate': j['gate'], 'hub': np.round(hub[i], 1).tolist(), 'cab': np.round(cab[i], 1).tolist(), 'face': round(float(np.arctan2(face[i, 1], face[i, 0])), 2), **({'teal': 1} if teal[i] else {})} for i, j in enumerate(jets) if hub[i, 0] > AREA[0]], open(DATA + '/bridges.json', 'w'), separators=(',', ':')); print(sum(teal), 'blue-green bridges', sorted({j['gate'] for j, t in zip(jets, teal) if t}))

# the airfield's signs: x, z, the way they face, kind, text
signs = json.load(open(BUILT + '/vectors.json'))['signs']; q = there([s['pos'] for s in signs]); a = np.radians([s['heading'] for s in signs]); face = np.stack([np.sin(a), -np.cos(a)], 1) @ TURN.T
json.dump([[round(float(p[0]), 1), round(float(p[2]), 1), round(float(np.arctan2(f[1], f[0])), 2), ['mandatory', 'location', 'direction', 'distance'].index(s['kind']), s['text']] for s, p, f in zip(signs, q, face) if p[0] > AREA[0]], open(DATA + '/signs.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(signs), 'signs')
