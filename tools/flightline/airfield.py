"""data/<airport>/airfield.json: the outline of what aircraft can roll on, from the Flightline model's surfaces: for the small maps and for keeping things off the paving.
Usage: FLIGHTLINE= GROUND= airfield.py   (needs numpy, shapely)"""
import json, os
import numpy as np, shapely
from ground import ATL, DATA, LEVEL, pieces
parts = [shapely.polygons(np.concatenate([at[ix], at[ix][:, :1]], 1)) for m, at, _, ix, _ in pieces('pavement') if m in ('ground_taxiway', 'ground_apron', 'ground_concrete', 'ground_runway', 'ground_shoulder', 'ground_green', 'ground_road', 'asphalt_taxiway', 'asphalt_apron', 'concrete_apron', 'asphalt_runway')]
g = np.concatenate(parts); g = g[shapely.area(g) > 1e-3]
if ATL: g = g[shapely.intersects(g, shapely.box(*LEVEL))]
u = shapely.union_all(shapely.buffer(shapely.union_all(g, grid_size=.02), 1.2)).buffer(-2.7).buffer(1.5)  # gaps closed, tracks and drains narrower than three metres gone
net = json.load(open(DATA + '/network.json'))
stands = shapely.union_all([shapely.LineString([net['nodes'][s['node']], s['stop']]).buffer(20) for s in net['stands'].values()])
u = max(shapely.get_parts(shapely.simplify(u.union(stands.difference(shapely.union_all([shapely.Polygon(t['p']) for t in json.load(open(DATA + '/terminals.json')) if t['kind'] not in ('beam', 'bridge') and len(t['p']) > 2]))), .7)), key=lambda p: p.area)
r1 = lambda c: [[round(x, 1), round(z, 1)] for x, z in c.coords[:-1]]; holes = [r1(h) for h in u.interiors if shapely.Polygon(h).area > 60]
json.dump({'source': '(c) OpenStreetMap contributors, ODbL; Flightline survey', 'pavement': [r1(u.exterior)], 'holes': holes, 'buildings': []}, open(DATA + '/airfield.json', 'w'), separators=(',', ':'))
print('pavement', round(u.area / 1e4), 'ha', len(holes), 'holes', len(u.exterior.coords) + sum(map(len, holes)), 'points', os.path.getsize(DATA + '/airfield.json') // 1000, 'KB')
