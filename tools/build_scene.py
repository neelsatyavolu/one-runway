"""Builds public/world from the downloaded pictures, elevation and map data.
Usage (numpy, pillow, scipy, shapely): build_scene.py <cache dir>"""
import glob, json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS, SITE, DATA, WORLD, SFO, HUB, CODE
Image.MAX_IMAGE_PIXELS = None
CACHE = sys.argv[1]; OUT = WORLD; os.makedirs(OUT, exist_ok=True)
air, ctx = load('airfield'), load('context')
f = Frame(air); R = 6378137.0
FIELD = SITE['field']    # metres above the sea of the pavement; the scene's zero
WATER = -4.6   # where the bay is drawn
LOW = -60 if CODE == 'katl' else -3.6  # no land lies lower

def merc(x, z):
    e, n = x * f.ux + z * f.un, x * f.un - z * f.ux
    lat, lon = f.lat0 + n / f.ky, f.lon0 + e / f.kx
    return R * np.radians(lon), R * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)), lat, lon
def grid(a, m):
    x = np.arange(a['x0'] + m / 2, a['x1'], m); z = np.arange(a['z0'] + m / 2, a['z1'], m)
    return np.meshgrid(x, z)
def mosaic(name, kind, bands):
    x0, y1, res, nx, ny = map(float, open(f'{CACHE}/{name}.txt').read().split()); nx, ny = int(nx), int(ny)
    big = np.zeros((ny * 2000, nx * 2000, bands), np.uint8)
    for i in range(nx):
        for j in range(ny):
            p = f'{CACHE}/{name}_{kind}_{i}_{j}.jpg'
            if os.path.exists(p): big[j * 2000:(j + 1) * 2000, i * 2000:(i + 1) * 2000] = np.asarray(Image.open(p).convert('RGB' if bands == 3 else 'L')).reshape(2000, 2000, bands)
    return big, x0, y1, res
def picture(name, kind='rgb', bands=3):
    a = AREAS[name]; X, Z = grid(a, a['m']); mx, my, _, _ = merc(X, Z)
    big, x0, y1, res = mosaic(name, kind, bands)
    at = [(y1 - my) / res - .5, (mx - x0) / res - .5]
    return np.stack([nd.map_coordinates(big[..., b], at, order=1, mode='nearest') for b in range(bands)], -1)

def elevation(X, Z):
    _, _, lat, lon = merc(X, Z); out = np.full(X.shape, np.nan)
    for zoom in (10, 13):
        n = 2 ** zoom; tx = (lon + 180) / 360 * n; ty = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
        names = [tuple(map(int, os.path.basename(p)[:-4].split('_')[2:])) for p in glob.glob(f'{CACHE}/dem_{zoom}_*.png')]
        i0, j0 = min(n[0] for n in names), min(n[1] for n in names); W, H = max(n[0] for n in names) - i0 + 1, max(n[1] for n in names) - j0 + 1
        big = np.full((H * 256, W * 256), np.nan)
        for i, j in names:
            p = np.asarray(Image.open(f'{CACHE}/dem_{zoom}_{i}_{j}.png').convert('RGB')).astype(float)
            big[(j - j0) * 256:(j - j0 + 1) * 256, (i - i0) * 256:(i - i0 + 1) * 256] = p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
        v = nd.map_coordinates(big, [(ty - j0) * 256 - .5, (tx - i0) * 256 - .5], order=1, mode='constant', cval=np.nan)
        out = np.where(np.isnan(v), out, v)
    return np.nan_to_num(out)

# ---- water: the sea and bay by flood from known water, stopped by the mapped coastline
def lines(tag, value):
    for e in ctx + air:
        if e.get('tags', {}).get(tag) == value and e.get('geometry'): yield [f(g['lat'], g['lon']) for g in e['geometry'] if g]
def water(name, m, wide):
    a = AREAS[name]; X, Z = grid(a, m)
    if CODE == 'katl': return np.zeros(X.shape, bool)  # far from any sea
    h = elevation(X, Z); low = h < 0.6
    px = lambda p: ((p[0] - a['x0']) / m, (p[1] - a['z0']) / m)
    if wide: return low
    img = Image.new('L', (X.shape[1], X.shape[0]), 0); d = ImageDraw.Draw(img)
    for l in lines('natural', 'coastline'): d.line([px(p) for p in l], fill=255, width=2)
    wall = np.asarray(img) > 0; lab, n = nd.label(~wall)
    out = np.zeros_like(low)
    size = nd.sum(np.ones_like(h), lab, range(1, n + 1)); mean = nd.mean(low, lab, range(1, n + 1))
    print('water parts', [(int(s * m * m), round(float(q), 2)) for s, q in sorted(zip(size, mean), reverse=True)[:8]])
    for k in range(n):
        if size[k] > 40 and mean[k] > .5: out |= lab == k + 1
    return out | (wall & nd.binary_dilation(out, iterations=2))
def signed(w, m): return nd.distance_transform_edt(w) * m - nd.distance_transform_edt(~w) * m

def save(name, arr, q): 
    p = f'{OUT}/{name}'; Image.fromarray(arr).save(p + '.png'); 
    subprocess.run(['cwebp', '-quiet', *(['-lossless'] if q is None else ['-q', str(q)]), '-m', '5', p + '.png', '-o', p + '.webp'], check=True); os.remove(p + '.png')
    print(name, arr.shape, os.path.getsize(p + '.webp') // 1000, 'KB')

def tidy(p):  # NAIP is flat and a little dark: open it up and take the haze out
    if CODE == 'katl':  # this one is bright and hazy instead: its black is taken down, and its woods and grass with it
        v = p.astype(np.float32) + 1; r, g, b = v[..., 0], v[..., 1], v[..., 2]; out = np.stack([np.interp(v[..., c] - 1, PALE[c], DEEP[c]) for c in range(3)], -1)
        # what is grey in it, concrete and asphalt and roofs, stays grey: the curves for grass and woods would turn it yellow
        grey = (np.clip((b / np.minimum(r, g) - .84) / .08, 0, 1) * np.clip((1.08 - g / r) / .05, 0, 1))[..., None]; even = out[..., :2].mean(-1, keepdims=True) * v / v.mean(-1, keepdims=True)
        return (out + (even - out) * grey).clip(0, 255).astype(np.uint8)
    v = p.astype(np.float32) / 255; v = np.clip((v - .10) / .80, 0, 1) ** .92
    grey = v.mean(-1, keepdims=True); out = np.clip(grey + (v - grey) * 1.18, 0, 1) * 255
    if SFO: out = np.stack([np.interp(out[..., c], [0, *HAZY[c], 255], [0, *CLEAR[c], 240]) for c in range(3)], -1)
    return out.astype(np.uint8)
# Atlanta's: nothing, the darkest shade, woods, a green lawn, dry grass or an old roof, concrete, white
PALE = [[0, 57, 75, 121, 166, 217, 255], [0, 67, 86, 131, 168, 217, 255], [0, 62, 78, 109, 130, 209, 255]]
DEEP = [[0, 13, 40, 86, 134, 192, 230], [0, 17, 53, 98, 136, 190, 229], [0, 12, 30, 53, 78, 181, 226]]
# how bright the land is at 1, 5, 25, 50, 75, 95 and 99 in the hundred: San Francisco's blue haze, and San Diego's picture to match it to
HAZY = [[52, 68, 99, 135, 161, 192, 218], [78, 92, 115, 145, 169, 200, 226], [68, 80, 107, 144, 173, 208, 234]]
CLEAR = [[25, 50, 92, 117, 141, 178, 198], [47, 63, 95, 118, 139, 175, 199], [28, 44, 78, 103, 127, 165, 194]]

step = sys.argv[2:] or ['pictures', 'land', 'things', 'field', 'terminals']
if 'pictures' in step:
    for n, q in (('near', 74), ('mid', 70), ('far', 72)): save(n, tidy(picture(n)), int(os.environ.get('QUALITY', q)))
if 'land' in step:
    M = 8.0; wm = water('mid', M, False); a = AREAS['mid']
    v = np.clip(128 + signed(wm, M) * 2, 0, 255).astype(np.uint8); save('mask', np.stack([v] * 3, -1), None)
    wf = water('far', 60.0, True); wf = nd.binary_opening(wf, iterations=1)
    save('mask-far', np.stack([np.clip(128 + signed(wf, 60) * .4, 0, 255)] * 3, -1).astype(np.uint8), None)
    # one mesh whose cells grow away from the airport
    def axis(lo, hi, fine, end0, end1):
        v = list(np.arange(lo, hi + 1, fine)); s = fine
        while v[-1] < end1: s = min(s * 1.09, 1100); v.append(v[-1] + s)
        s = fine
        while v[0] > end0: s = min(s * 1.09, 1100); v.insert(0, v[0] - s)
        return np.array(v)
    xs = axis(*SITE['fine'][:2], 25, AREAS['far']['x0'], AREAS['far']['x1']); zs = axis(*SITE['fine'][2:], 25, AREAS['far']['z0'], AREAS['far']['z1'])
    X, Z = np.meshgrid(xs, zs); h = elevation(X, Z) - FIELD
    # flat where planes roll
    d = np.maximum(np.maximum(SITE['flat'][0] - X, X - SITE['flat'][1]), np.maximum(SITE['flat'][2] - Z, Z - SITE['flat'][3])); flat = np.clip(d / 260, 0, 1); flat = flat * flat * (3 - 2 * flat)
    if not HUB: diag = np.maximum(np.hypot(X - 1565, Z + 525) - 330, 0); fl2 = np.clip(diag / 200, 0, 1); flat = np.minimum(flat, fl2 * fl2 * (3 - 2 * fl2))
    h = np.maximum(h, LOW) * flat
    def at(w, a, m): return nd.map_coordinates(w.astype(float), [(Z - a['z0']) / m - .5, (X - a['x0']) / m - .5], order=1, mode='constant', cval=-1)
    near = at(wm, a, M); far = at(wf, AREAS['far'], 60.0); w = np.where(near >= 0, near, far)
    h = np.where(w > .5, WATER, h)
    open(f'{OUT}/land.bin', 'wb').write(np.array([len(xs), len(zs)], '<i4').tobytes() + xs.astype('<f4').tobytes() + zs.astype('<f4').tobytes() + np.round(h * 10).astype('<i2').tobytes())
    print('land', X.shape, 'highest', h.max())
if 'things' in step:
    from shapely.geometry import Polygon, Point
    a = AREAS['mid']; pic = tidy(picture('mid')); M = a['m']
    HX, HZ = grid(a, 16.0); hill = elevation(HX, HZ) - FIELD
    ground = lambda x, z: float(hill[min(hill.shape[0] - 1, int((z - a['z0']) / 16)), min(hill.shape[1] - 1, int((x - a['x0']) / 16))])
    def num(s):
        try: return float(str(s).replace('m', '').strip())
        except ValueError: return None
    rng = np.random.default_rng(5); out = []; seen = set(); polys = []
    pavement = [Polygon(p).buffer(0) for p in json.load(open(DATA + '/airfield.json'))['pavement'] if len(p) > 3]
    af = json.load(open(DATA + '/airfield.json')); holes = [Polygon(p).buffer(0) for p in af.get('holes', []) if len(p) > 3]
    OWN = [Polygon(o['p']).buffer(2) for o in json.load(open(DATA + '/terminals.json')) if o['kind'] != 'bridge' and len(o['p']) > 2] + [Point(*((1604, 862) if CODE == 'katl' else (1412, 865))).buffer(16)] if HUB else []
    for e in air + ctx:
        t = e.get('tags', {}); g = e.get('geometry')
        if not g or e['type'] != 'way' or not (t.get('building') or t.get('building:part')) or e['id'] in seen: continue
        seen.add(e['id']); ring = [f(p['lat'], p['lon']) for p in g if p]
        if len(ring) < 4 or ring[0] != ring[-1]: continue
        poly = Polygon(ring[:-1]).simplify(.6)
        if not poly.is_valid or poly.area < 45 or poly.geom_type != 'Polygon': continue
        name = t.get('name', ''); kind = t['building'] if t.get('building') else 'part'
        c = poly.representative_point()
        if not (a['x0'] < c.x < a['x1'] and a['z0'] < c.y < a['z1']): continue
        if name.startswith('Terminal') or kind in ('roof', 'carport') and poly.area < 150: continue
        if any(p.contains(c) for p in OWN): continue  # a model of its own
        on = any(p.contains(c) for p in pavement) and not any(p.contains(c) for p in holes)
        if SITE['demolished'] and SITE['demolished'][0] < c.x < SITE['demolished'][1] and SITE['demolished'][2] < c.y < SITE['demolished'][3]: continue  # demolished for the new Terminal 1
        if on and SITE['ramp'][0] < c.x < SITE['ramp'][1] and SITE['ramp'][2] < c.y < SITE['ramp'][3]: continue
        h = num(t.get('height')) or (num(t.get('building:levels')) or 0) * 3.3
        if not h: h = {'house': 5.5, 'detached': 5.5, 'garage': 3, 'shed': 3, 'apartments': 11, 'office': 13, 'hotel': 20, 'commercial': 8, 'industrial': 9, 'warehouse': 9, 'retail': 6}.get(kind) or (5.5 if poly.area < 260 else 8 if poly.area < 1500 else 10) * rng.uniform(.85, 1.2)
        if 'Sheraton' in name and 'Tent' not in name: h = 38 if 'Bay Tower' in name else 30
        if poly.area < 260: base = 0
        else: base = 1
        i, j = int((c.x - a['x0']) / M), int((c.y - a['z0']) / M); roof = pic[max(0, j - 1):j + 2, max(0, i - 1):i + 2].reshape(-1, 3).mean(0)
        flat = SITE['flat'][0] < c.x < SITE['flat'][1] and SITE['flat'][2] < c.y < SITE['flat'][3]
        out.append({'p': [round(v, 1) for q in list(poly.exterior.coords)[:-1] for v in q], 'h': round(h, 1), 'y': 0 if flat else round(max(LOW + .1, ground(c.x, c.y)), 1), 'c': [int(v) for v in roof], 'k': base})
    # trees where the near-infrared says something green stands, thinned by chance
    n = AREAS['near']; nir = picture('near', 'nir', 1)[..., 0].astype(float); rgb = picture('near').astype(float)
    ndvi = (nir - rgb[..., 0]) / (nir + rgb[..., 0] + 1); dark = rgb.mean(-1)
    leaf = nd.uniform_filter(((ndvi > .12) & (dark < 105)).astype(float), 5)
    js, is_ = np.nonzero(leaf > .72); order = rng.permutation(len(js))[:200000]; taken = np.zeros(leaf.shape, bool); trees = []
    sea = water('mid', 8.0, False); deep = signed(sea, 8.0); mid = AREAS['mid']
    def wet(x, z):  # weed and shadows on the bay look green too
        a, c = int((z - mid['z0']) / 8), int((x - mid['x0']) / 8); return 0 <= a < deep.shape[0] and 0 <= c < deep.shape[1] and deep[a, c] > 5
    for k in order:
        j, i = js[k], is_[k]
        if taken[max(0, j - 4):j + 5, max(0, i - 4):i + 5].any(): continue
        x, z = n['x0'] + (i + .5) * n['m'], n['z0'] + (j + .5) * n['m']
        if any(b[0] < x < b[1] and b[2] < z < b[3] for b in SITE['bare']): continue
        if wet(x, z): continue
        taken[j, i] = True; trees.append((x, z))
        if len(trees) >= 9000: break
    hs = elevation(np.array([[t[0] for t in trees]]), np.array([[t[1] for t in trees]]))[0] - FIELD
    T = [[round(x, 1), round(max(LOW, 0 if (SITE['flat'][0] < x < SITE['flat'][1] and SITE['flat'][2] < z < SITE['flat'][3]) else y), 1), round(z, 1)] for (x, z), y in zip(trees, hs)]
    piers = [] if HUB else [[round(v, 1) for p in l for v in p] for l in lines('man_made', 'pier')]
    json.dump({'buildings': out, 'trees': [v for t in T for v in t], 'piers': piers}, open(f'{OUT}/things.json', 'w'), separators=(',', ':'))
    print('buildings', len(out), 'trees', len(T), 'KB', os.path.getsize(f'{OUT}/things.json') // 1000)

if 'field' in step:
    # one metre a pixel over the airfield: distance to the pavement's edge (red), to the nearest
    # taxi line (green) and to the nearest gate line (blue), so the shader can draw sharp paint
    F = SITE['rect']; K, STEP = (3, 2) if SFO else (4, 1)  # drawn at K to the metre, kept at STEP metres a pixel
    af = json.load(open(DATA + '/airfield.json')); net = json.load(open(DATA + '/network.json'))
    img = Image.new('1', (F['w'] * K, F['h'] * K), 0); d = ImageDraw.Draw(img); px = lambda q: ((q[0] - F['x0']) * K, (q[1] - F['z0']) * K)
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    U = unary_union([Polygon(p).buffer(0) for p in af['pavement'] if len(p) > 3]).buffer(.8).buffer(-.8)
    if af.get('holes'): U = U.difference(unary_union([Polygon(h).buffer(0) for h in af['holes']]))
    # the picture shows parked freighters on the cargo ramp: pave over them, planes of ours stand there
    from shapely.geometry import LineString, MultiPoint
    if not SFO:
        c, s = math.cos(2.81), math.sin(2.81)
        U = unary_union([U, MultiPoint([(x + c * k, z + s * k) for x, z in ((1614, -401), (1702, -330)) for k in (16, -62)] + [(1570, -600), (1580, -500), (1660, -605), (1700, -565), (1790, -420), (1775, -470)]).convex_hull.buffer(30)])
    for g in getattr(U, 'geoms', [U]):
        d.polygon([px(q) for q in g.exterior.coords], fill=1)
        for hole in g.interiors: d.polygon([px(q) for q in hole.coords], fill=0)
    for l in net['runways']:
        (ox, oz), (ux, uz) = l['origin'], l['u']; w = l['width'] / 2; at = lambda s, t: px((ox + s * ux - t * uz, oz + s * uz + t * ux))
        d.polygon([at(0, -w), at(l['length'], -w), at(l['length'], w), at(0, w)], fill=1)
    pave = np.asarray(img); sd = (nd.distance_transform_edt(pave) - nd.distance_transform_edt(~pave)) / K
    small = lambda v: v.reshape(F['h'] // STEP, K * STEP, F['w'] // STEP, K * STEP).mean((1, 3)); sd = small(sd)
    def lines_field(polys):
        im = Image.new('1', (F['w'] * K, F['h'] * K), 0); dr = ImageDraw.Draw(im)
        for l in polys: dr.line([px(q) for q in l], fill=1, width=1)
        return small(nd.distance_transform_edt(~np.asarray(im)) / K)
    marks = json.load(open(CACHE + '/lines.json'))
    enc = lambda v, span: np.clip(v / span * 255, 0, 255)
    save('field', np.stack([np.clip(128 + sd * 8, 0, 255), enc(lines_field(marks['taxi']), 6), enc(lines_field(marks['stands']), 6)], -1).astype(np.uint8), None)
if 'terminals' in step:
    out = []
    for e in air:
        t = e.get('tags', {}); g = e.get('geometry')
        if t.get('aeroway') in ('terminal', 'hangar') and g and t.get('building'): out.append({'name': t.get('name', ''), 'kind': t['aeroway'], 'p': [f(q['lat'], q['lon']) for q in g[:-1]], 'h': t.get('height')})
        if HUB and t.get('building') == 'parking' and g and len(g) > 4 and g[0] == g[-1]: out.append({'name': t.get('name', ''), 'kind': 'garage', 'p': [f(q['lat'], q['lon']) for q in g[:-1]], 'h': t.get('height') or str(3.1 * float(t.get('building:levels', 5)))})
        if t.get('aeroway') == 'jet_bridge' and g: out.append({'name': t.get('ref', ''), 'kind': 'bridge', 'p': [f(q['lat'], q['lon']) for q in g]})
    for e in air:
        if e['type'] == 'relation' and e.get('tags', {}).get('building') == 'hangar':
            for m in e.get('members', []):
                if m.get('role') == 'outer' and m.get('geometry'): out.append({'name': 'Coast Guard', 'kind': 'hangar', 'p': [f(q['lat'], q['lon']) for q in m['geometry'][:-1]], 'h': '14'})
    if SFO: # the people mover's beams; tail tracks and the depot are left out
        rail = json.load(open(DATA + '/raw/rail.json'))['elements']
        for e in rail:
            t = e.get('tags', {}); q = [f(p['lat'], p['lon']) for p in e.get('geometry') or [] if p]
            if t.get('railway') == 'monorail' and len(q) > 1: out.append({'name': t.get('name', ''), 'kind': 'beam', 'p': q})
    out = list({json.dumps(o['p']): o for o in out}.values())  # a relation can be listed twice
    json.dump(out, open(DATA + '/terminals.json', 'w'), separators=(',', ':')); print('terminals', [(o['name'], o['kind'], len(o['p'])) for o in out if o['kind'] != 'bridge'], 'bridges', sum(o['kind'] == 'bridge' for o in out))
