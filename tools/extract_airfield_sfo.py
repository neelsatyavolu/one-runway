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
# the ways on, off and over the runways, wide enough for any wheel; and room for the tail behind the last lane of a pier
hold = {k: c['hold'] for k, c in net['connectors'].items()}; ways_over = []
for k, c in net['connectors'].items():
    ways_over += [[c['hold'], *c.get('way', {}).get(l, []), net['nodes'][l]] for l in c['links']] + [[c['hold'], *p] for p in c['entries'].values()] + [[*x['path'], c['hold']] for x in c['exits'].values()]
    if c.get('cross') and ('over' in c or 'over' not in net['connectors'][c['cross']]): ways_over.append([c['hold'], *c.get('over', []), hold[c['cross']]])
ours += [LineString(w).buffer(16) for w in ways_over]
def on(a, b, m): L = LineString([a, b]).length; return [b[0] + (b[0] - a[0]) * m / L, b[1] + (b[1] - a[1]) * m / L]
tails = [LineString([net['nodes'][e['a']], on(net['nodes'][e['a']], net['nodes'][e['b']], 28)]).buffer(15.5) for e in net['edges'] if e['b'][0] == 'x']
stands = tails + [LineString([net['nodes'][s['node']], s['stop']]).buffer(24) for s in net['stands'].values()]
base = unary_union(aprons + ways + ours)
# between a pier and its lane it is all concrete, though the map leaves strips open
ramp = box(400, 440, 1720, 1720); inner = Polygon([(985, 745), (1270, 745), (1395, 870), (1395, 1140), (1175, 1140), (1000, 1230), (880, 1075), (840, 930), (965, 890)])
field = unary_union([base, unary_union([base.intersection(ramp), *stands]).buffer(34).buffer(-34)]).difference(inner.difference(unary_union(stands)))
field = unary_union([field.buffer(14).buffer(-20).buffer(6), *run]).difference(houses.buffer(.3)).simplify(.5)
parts = [p for p in getattr(field, 'geoms', [field]) if p.area > 400]
out, small = [], 0
for p in parts:
    # rings with holes are cut in slices, so every outline is a plain one
    if not p.interiors: out.append(p); continue
    q = Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 60]); x0, z0, x1, z1 = q.bounds; out.append(q)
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
