"""data/ksfo/airfield.json: San Francisco's paving, from the mapped aprons, taxiways and runways. Usage: extract_airfield_sfo.py [picture.png] (shapely, pillow)"""
import json, os, sys
os.environ['AIRPORT'] = 'ksfo'; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import LineString, Polygon, MultiPolygon, box
from shapely.ops import unary_union
from osm_frame import Frame, load
from areas import DATA
els = load('airfield'); f = Frame(els); tag = lambda e, k: e.get('tags', {}).get(k); geo = lambda e: [tuple(f(p['lat'], p['lon'])) for p in e.get('geometry') or [] if p]
net = json.load(open(DATA + '/network.json'))
ring = lambda e: Polygon(geo(e)).buffer(0) if len(geo(e)) > 3 else Polygon()
aprons = [ring(e) for e in els if tag(e, 'aeroway') == 'apron']
ways = [LineString(geo(e)).buffer(15.5, cap_style=2) for e in els if tag(e, 'aeroway') in ('taxiway', 'taxilane') and len(geo(e)) > 1]
houses = unary_union([ring(e) for e in els if tag(e, 'building')])
run = []
for l in net['runways']:
    (ox, oz), (ux, uz), L = l['origin'], l['u'], l['length']; at = lambda s, t: (ox + s * ux - t * uz, oz + s * uz + t * ux)
    run.append(Polygon([at(-60, -30.5), at(L + 60, -30.5), at(L + 60, 30.5), at(-60, 30.5)]))
# the strips joined on by hand, where our own lines run beside the mapped ones
ours = [LineString([net['nodes'][e['a']], *e['bends'], net['nodes'][e['b']]]).buffer(15.5) for e in net['edges']]
stands = [LineString([net['nodes'][s['node']], s['stop']]).buffer(24) for s in net['stands'].values()]
base = unary_union(aprons + ways + ours)
# between a pier and its lane it is all concrete, though the map leaves strips open
ramp = box(400, 440, 1720, 1720); inner = Polygon([(985, 745), (1270, 745), (1395, 870), (1395, 1140), (1175, 1140), (1000, 1230), (880, 1075), (840, 930), (965, 890)])
field = unary_union([base, unary_union([base.intersection(ramp), *stands]).buffer(34).buffer(-34)]).difference(inner)
field = unary_union([field.buffer(6).buffer(-12).buffer(6), *run]).difference(houses.buffer(.3)).simplify(.5)
parts = [p for p in getattr(field, 'geoms', [field]) if p.area > 400]
out, small = [], 0
for p in parts:
    # rings with holes are cut in slices, so every outline is a plain one
    if not p.interiors: out.append(p); continue
    q = Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 60]); x0, z0, x1, z1 = q.bounds; out.append(q)
rings = [[round(v, 1) for v in c] for c in []]
pave = []
for p in out: pave.append([[round(x, 1), round(z, 1)] for x, z in p.exterior.coords[:-1]])
holes = [[[round(x, 1), round(z, 1)] for x, z in h.coords[:-1]] for p in out for h in p.interiors]
json.dump({'source': '(c) OpenStreetMap contributors, ODbL', 'pavement': pave, 'holes': holes, 'buildings': []}, open(DATA + '/airfield.json', 'w'), separators=(',', ':'))
print(len(pave), 'pieces', len(holes), 'holes', sum(map(len, pave + holes)), 'points', os.path.getsize(DATA + '/airfield.json') // 1000, 'KB')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (2080, 1500), '#7d8f62'); D = ImageDraw.Draw(im); P = lambda q: [((x + 340) / 2, (z + 1040) / 2) for x, z in q]
    for r in pave: D.polygon(P(r), fill='#b9b9b4')
    for r in holes: D.polygon(P(r), fill='#7d8f62')
    im.save(sys.argv[1])
