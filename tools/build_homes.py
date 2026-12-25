"""Homes under the flight path, as rectangles: public/world/homes.json. Usage: build_homes.py (numpy, pillow, shapely).
Input: data/ksan/raw/homes.json, from homes.overpassql. Needs things.json and mid.webp to be there already."""
import json, math, os, sys
import numpy as np
from PIL import Image
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS, SITE, DATA, WORLD, SFO, HUB
OUT = WORLD; f = Frame(load('airfield')); A = AREAS['mid']
pic = np.asarray(Image.open(f'{OUT}/mid.webp').convert('RGB')).astype(float); M = (A['x1'] - A['x0']) / pic.shape[1]
old = [Polygon(list(zip(b['p'][::2], b['p'][1::2]))).buffer(1) for b in json.load(open(f'{OUT}/things.json'))['buildings']]; tree = STRtree(old)
rng = np.random.default_rng(11); homes = []; blocks = []; seen = set(); B = SITE['homes']
def num(s):
    try: return float(str(s).replace('m', '').strip())
    except ValueError: return None
def tone(x, z):
    i, j = int((x - A['x0']) / M), int((z - A['z0']) / M); return pic[max(0, j - 1):j + 2, max(0, i - 1):i + 2].reshape(-1, 3).mean(0)
for e in load('homes'):
    t = e.get('tags', {}); g = e.get('geometry')
    if not g or e['id'] in seen or t['building'] in ('roof', 'carport', 'garage', 'shed'): continue
    seen.add(e['id']); poly = Polygon([f(p['lat'], p['lon']) for p in g]).buffer(0)
    if poly.is_empty or poly.geom_type != 'Polygon' or poly.area < 45: continue
    c = poly.representative_point()
    if any(old[k].intersects(poly) for k in tree.query(poly)) or SITE['own'][0] < c.x < SITE['own'][1] and SITE['own'][2] < c.y < SITE['own'][3]: continue
    r = np.array(poly.minimum_rotated_rectangle.exterior.coords)[:4]; a, b = r[1] - r[0], r[2] - r[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    w, d = np.hypot(*a), np.hypot(*b); mid = r.mean(0); full = poly.area / (w * d)
    h = num(t.get('height')) or (num(t.get('building:levels')) or 0) * 3.2 or {'house': 5.5, 'detached': 5.5, 'apartments': 9.5, 'office': 12, 'hotel': 18, 'commercial': 6.5, 'industrial': 8, 'warehouse': 8, 'retail': 5.5}.get(t['building'], 5.4 if poly.area < 280 else 7 if poly.area < 900 else 9) * rng.uniform(.88, 1.2)
    if not (A['x0'] + 9 < mid[0] < A['x1'] - 9 and A['z0'] + 9 < mid[1] < A['z1'] - 9) or B and not (B[0] < mid[0] < B[1] and B[2] < mid[1] < B[3]): continue
    col = tone(mid[0], mid[1])
    if poly.area > 420 and full < .86 or h > 24:
        q = list(poly.simplify(.8).exterior.coords)[:-1]; blocks.append({'p': [round(v, 1) for p in q for v in p], 'h': round(h, 1), 'c': [int(v) for v in col]}); continue
    k = math.sqrt(full); flat = int(poly.area > 330 or t['building'] in ('commercial', 'retail', 'industrial', 'office', 'apartments') or rng.random() < .18)
    homes += [round(mid[0]), round(mid[1]), round(w * k * 10), round(d * k * 10), round(math.atan2(a[1], a[0]) * 100), round(h * 10), int(col[0]) << 16 | int(col[1]) << 8 | int(col[2]), flat]
# trees: where the picture is green, and here and there in the yards; never on a roof or a road
from scipy.spatial import cKDTree
walls = [Point(homes[i], homes[i + 1]).buffer(max(homes[i + 2], homes[i + 3]) / 20 + 1) for i in range(0, len(homes), 8)] + [Polygon(list(zip(b['p'][::2], b['p'][1::2]))) for b in blocks] + old; wall = STRtree(walls)
ways = [(r['p'][i] + (r['p'][i + k] - r['p'][i]) * q / 12, r['p'][i + 1] + (r['p'][i + k + 1] - r['p'][i + 1]) * q / 12) for r in json.load(open(f'{OUT}/roads.json')) for k in [3] for i in range(0, len(r['p']) - 3, 3) for q in range(12)]; way = cKDTree(ways)
green = pic[..., 1] - np.maximum(pic[..., 0], pic[..., 2]); had = json.load(open(f'{OUT}/things.json'))['trees']; have = [(had[i], had[i + 2]) for i in range(0, len(had), 3)]; taken = cKDTree(have); trees = []; own = set()
def plant(x, z, room):
    if (int(x // room), int(z // room)) in own or taken.query((x, z))[0] < 9 or way.query((x, z))[0] < 15 or len(wall.query(Point(x, z), 'within')): return
    q = SITE['quiet']
    if q[0] < x < q[1] and q[2] < z < q[3] or not HUB and abs(z) < 130 and x > 2900 and x < 3300: return
    own.add((int(x // room), int(z // room))); trees.extend([round(x), round(z)])
for x0, x1 in SITE['town']:
    X, Z = rng.uniform(x0, x1, 60000), rng.uniform(*((1700, 4200) if SFO and x0 == -300 else (-3000, 3200) if SFO else (-2300, 3600) if HUB else (-1500, 1350)), 60000)
    for x, z in zip(X, Z):
        if len(trees) > (9000 if x0 > 0 or SFO and x0 < -300 else 15000): break
        if green[int((z - A['z0']) / M), int((x - A['x0']) / M)] > 5: plant(x, z, 9)
for i in range(0, len(homes), 8):
    if rng.random() < .45: t = rng.uniform(0, 6.28); r = homes[i + 2] / 20 + rng.uniform(3, 7); plant(homes[i] + r * math.cos(t), homes[i + 1] + r * math.sin(t), 9)
print('trees', len(trees) // 2)
json.dump({'homes': homes, 'blocks': blocks, 'trees': trees}, open(f'{OUT}/homes.json', 'w'), separators=(',', ':'))
print('homes', len(homes) // 8, 'blocks', len(blocks), 'KB', os.path.getsize(f'{OUT}/homes.json') // 1000)
