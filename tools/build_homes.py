"""Homes under the flight path, as rectangles: public/world/homes.json. Usage: build_homes.py (numpy, pillow, shapely).
Input: data/ksan/raw/homes.json, from homes.overpassql. Needs things.json and mid.webp to be there already."""
import json, math, os, sys
import numpy as np
from PIL import Image
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS
OUT = os.path.join(HERE, '..', 'public', 'world'); f = Frame(load('airfield')); A = AREAS['mid']
pic = np.asarray(Image.open(f'{OUT}/mid.webp').convert('RGB')).astype(float); M = (A['x1'] - A['x0']) / pic.shape[1]
old = [Polygon(list(zip(b['p'][::2], b['p'][1::2]))).buffer(1) for b in json.load(open(f'{OUT}/things.json'))['buildings']]; tree = STRtree(old)
rng = np.random.default_rng(11); homes = []; blocks = []; seen = set()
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
    if any(old[k].intersects(poly) for k in tree.query(poly)) or -260 < c.x < 2950 and -700 < c.y < 760: continue
    r = np.array(poly.minimum_rotated_rectangle.exterior.coords)[:4]; a, b = r[1] - r[0], r[2] - r[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    w, d = np.hypot(*a), np.hypot(*b); mid = r.mean(0); full = poly.area / (w * d)
    h = num(t.get('height')) or (num(t.get('building:levels')) or 0) * 3.2 or {'house': 5.5, 'detached': 5.5, 'apartments': 9.5, 'office': 12, 'hotel': 18, 'commercial': 6.5, 'industrial': 8, 'warehouse': 8, 'retail': 5.5}.get(t['building'], 5.4 if poly.area < 280 else 7 if poly.area < 900 else 9) * rng.uniform(.88, 1.2)
    col = tone(mid[0], mid[1])
    if poly.area > 420 and full < .86 or h > 24:
        q = list(poly.simplify(.8).exterior.coords)[:-1]; blocks.append({'p': [round(v, 1) for p in q for v in p], 'h': round(h, 1), 'c': [int(v) for v in col]}); continue
    k = math.sqrt(full); flat = int(poly.area > 330 or t['building'] in ('commercial', 'retail', 'industrial', 'office', 'apartments') or rng.random() < .18)
    homes += [round(mid[0]), round(mid[1]), round(w * k * 10), round(d * k * 10), round(math.atan2(a[1], a[0]) * 100), round(h * 10), int(col[0]) << 16 | int(col[1]) << 8 | int(col[2]), flat]
json.dump({'homes': homes, 'blocks': blocks}, open(f'{OUT}/homes.json', 'w'), separators=(',', ':'))
print('homes', len(homes) // 8, 'blocks', len(blocks), 'KB', os.path.getsize(f'{OUT}/homes.json') // 1000)
