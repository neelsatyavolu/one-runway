"""Paves whatever a plane can taxi along: the diagram's outline is narrower than some lines of our network.
Usage (numpy, shapely), after lines.ts and before build_scene.py field: widen.py <cache dir>. Safe to repeat."""
import json, os, sys
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
HERE = os.path.dirname(os.path.abspath(__file__)); PATH = os.path.join(HERE, '../data/ksan/airfield.json')
HALF = 13.5  # metres of pavement on each side of a line
air = json.load(open(PATH)); mapped = air['pavement'][:air.get('mapped', len(air['pavement']))]
old = unary_union([Polygon(p).buffer(0) for p in mapped if len(p) > 3]).buffer(.8).buffer(-.8)
lines = json.load(open(sys.argv[1] + '/lines.json'))
strips = unary_union([LineString(l).buffer(w, cap_style=c) for name, w, c in (('taxi', HALF, 1), ('stands', 8, 2)) for l in lines[name] if len(l) > 1])
runway = box(-5, -30.5, air['length'] + 5, 30.5)
# with the runway in, so no sliver is left between it and a turn; inside corners come out round
new = unary_union([old, strips, runway]).buffer(15).buffer(-15).difference(unary_union([old.buffer(-.5), runway]))
def whole(g):  # no holes: cut through the middle of each until none is left
    if g.geom_type != 'Polygon': return [q for p in getattr(g, 'geoms', []) for q in whole(p)]
    if not g.interiors: return [g]
    x0, z0, x1, z1 = g.bounds; x = g.interiors[0].centroid.x
    return whole(g.intersection(box(x0 - 1, z0 - 1, x, z1 + 1))) + whole(g.intersection(box(x, z0 - 1, x1 + 1, z1 + 1)))
extra = [p.simplify(.15) for p in whole(new) if p.buffer(-.1).area > .5]
turn = sum(1 if Polygon(p).exterior.is_ccw else -1 for p in mapped if len(p) > 3) > 0
rings = [list(p.exterior.coords)[:-1] for p in extra]; rings = [r if Polygon(r).exterior.is_ccw == turn else r[::-1] for r in rings]
air['mapped'] = len(mapped); air['pavement'] = mapped + [[[round(v, 1) for v in q] for q in r] for r in rings]
json.dump(air, open(PATH, 'w'), separators=(',', ':')); print('mapped', len(mapped), 'added', len(extra), 'square metres', round(sum(p.area for p in extra)))
