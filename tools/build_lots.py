"""Open car parks round the airport: public/world/lots.json, outlines with the way their rows run, and every parked car. Input: data/ksan/raw/lots.json (lots.overpassql)."""
import json, math, os, sys
import numpy as np
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS, SITE, DATA, WORLD, SFO, HUB, CODE
OUT = WORLD; f = Frame(load('airfield')); rng = np.random.default_rng(3)
things = json.load(open(f'{OUT}/things.json'))['buildings']; est = json.load(open(f'{OUT}/homes.json')); H = est['homes']
walls = [Polygon(list(zip(b['p'][::2], b['p'][1::2]))).buffer(.8) for b in things + est['blocks']] + [Point(H[i], H[i + 1]).buffer(max(H[i + 2], H[i + 3]) / 20 + 1) for i in range(0, len(H), 8)]; near = STRtree(walls)
roads = []
from shapely.geometry import LineString
for r in json.load(open(f'{OUT}/roads.json')): roads.append(LineString(list(zip(r['p'][::3], r['p'][1::3]))).buffer(r['n'] * (1.75 if r['one'] else 3.5) + 1.6))
road = STRtree(roads); pave = [Polygon(p).buffer(4) for p in json.load(open(DATA + '/airfield.json'))['pavement'] if len(p) > 3]
# drawn already, or changed since: the terminals' own ground and the tower's yard
ours = unary_union(([] if HUB else [box(-260, 100, 740, 860), box(500, 100, 2110, 640), box(1260, -470, 2110, -180)]) + pave)
lots, cars, seen = [], [], set()
# the hire-car yard on the harbour side, traced from the photograph
TRACED = [[(1742, 612), (1572, 662), (1400, 700), (1249, 720), (1128, 722), (1117, 648), (1194, 622), (1326, 598), (1429, 572), (1583, 538), (1750, 520)]]
# San Francisco's staff and hire-car parks, which the map lacks: traced from the public aerial photograph
SFO_TRACED = [[(-340, 372), (-182, 371), (-130, 423), (-145, 452), (-292, 457), (-340, 412)], [(-180, 635), (-130, 608), (-95, 612), (-50, 660), (-60, 690), (-105, 722), (-125, 712)], [(-88, 795), (-20, 715), (8, 722), (38, 768), (-68, 878), (-98, 838)], [(90, 560), (165, 560), (150, 590), (120, 605)],
    [(230, 548), (258, 505), (283, 505), (280, 575), (268, 590)], [(205, 670), (270, 607), (300, 640), (255, 690), (225, 700)], [(724, -344), (708, -350), (714, -364), (734, -400), (758, -424), (768, -440), (782, -430), (735, -372)], [(-30, 875), (5, 845), (40, 860), (-10, 900)],
    [(500, 1385), (520, 1372), (555, 1374), (582, 1396), (582, 1410), (530, 1443), (500, 1455), (440, 1462), (408, 1450), (405, 1440), (450, 1425), (470, 1405)], [(555, 1365), (592, 1345), (590, 1390), (575, 1385)], [(607, 1345), (640, 1320), (672, 1322), (670, 1340), (612, 1385), (605, 1375)],
    [(682, 1558), (715, 1565), (745, 1630), (700, 1630)], [(392, 1372), (440, 1340), (480, 1352), (500, 1362), (440, 1392), (405, 1397)],
    [(-365, -289), (-312, -237), (-293, -206), (-312, -170), (-368, -114), (-407, -153), (-432, -201), (-404, -237)]] if SFO else []
TALL = np.array(__import__('PIL.Image').Image.open(DATA + '/tall.png')) if HUB else None  # from tools/flightline/structures.py: where a building stands, 1 m a pixel from CORNER
CORNER = (-1500, -900) if CODE == 'katl' else (-1500, -1500)
def under(x, z): i, j = int(x) - CORNER[0], int(z) - CORNER[1]; return HUB and 2 <= i < TALL.shape[1] and 2 <= j < TALL.shape[0] and TALL[j - 2:j + 3, i - 2:i + 3].any()
mapped = []; B = SITE['parks']
for e in load('lots'):
    if e.get('tags', {}).get('amenity') != 'parking' or e['id'] in seen or not e.get('geometry'): continue
    seen.add(e['id']); mapped.append(([f(g['lat'], g['lon']) for g in e['geometry']], ours))
for outline, taken in mapped + [(t, unary_union(pave)) for t in TRACED if not HUB] + [(t, Polygon()) for t in SFO_TRACED]:
    p = Polygon(outline).buffer(0)
    if p.is_empty or not (B[0] < p.centroid.x < B[1] and B[2] < p.centroid.y < B[3]): continue
    p = p.difference(taken) if taken.is_empty or not SFO else p.difference(taken).difference(unary_union([Polygon(t) for t in SFO_TRACED]))
    hit = [walls[k] for k in near.query(p)] + [roads[k] for k in road.query(p)]
    if hit: p = p.difference(unary_union(hit))
    for q in (p.geoms if hasattr(p, 'geoms') else [p]):
        q = q.buffer(-.3).simplify(.6)
        if q.is_empty or q.geom_type != 'Polygon' or q.area < 500: continue
        r = np.array(q.minimum_rotated_rectangle.exterior.coords)[:3]; a, b = r[1] - r[0], r[2] - r[1]; d = a if np.hypot(*a) > np.hypot(*b) else b
        turn = math.pi / 4 if SFO_TRACED and outline is SFO_TRACED[0] else math.atan2(d[1], d[0]); flat = affinity.rotate(q, -turn, origin=(0, 0), use_radians=True); x0, z0, x1, z1 = flat.bounds
        lots.append({'p': [round(v, 1) for c in q.exterior.coords[:-1] for v in c], 'h': [[round(v, 1) for c in i.coords[:-1] for v in c] for i in q.interiors], 't': round(turn, 4), 'x': round(x0, 1), 'z': round(z0, 1)})
        full = rng.uniform(.35, .85); inner = flat.buffer(-1.2); z = z0 + 3
        while z < z1:  # rows 17 m apart, two deep: cars at 3 and 14 from the last aisle
            for off in (0, 11.2):
                x = x0 + 1.5
                while x < x1:
                    if rng.random() < full and inner.contains(box(x - 1, z + off - 2.3, x + 1, z + off + 2.3)):
                        c, s = math.cos(turn), math.sin(turn)
                        if not under(x * c - (z + off) * s, x * s + (z + off) * c): cars += [round((x * c - (z + off) * s) * 10), round((x * s + (z + off) * c) * 10), round((turn + math.pi / 2 + (math.pi if rng.random() < .3 else 0)) * 100)]
                    x += 2.7
            z += 17
# what tools/flightline/structures.py added stays
kept = {k: v for k, v in json.load(open(f'{OUT}/lots.json')).items() if k not in ('lots', 'cars')} if os.path.exists(f'{OUT}/lots.json') else {}
json.dump({'lots': lots, 'cars': cars, **kept}, open(f'{OUT}/lots.json', 'w'), separators=(',', ':')); print(len(lots), 'lots', len(cars) // 3, 'cars', os.path.getsize(f'{OUT}/lots.json') // 1000, 'KB')
