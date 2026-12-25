"""The airport's own small roads (service roads, ramps to the car parks), as 'drives' in things.json: x,z point runs in decimetres, for those off the airfield's paving.
Input: data/<airport>/raw/service.json and streets.json. Usage: AIRPORT= build_drives.py, then tools/town.mjs"""
import json, os, sys
import numpy as np, shapely
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE + '/flightline', HERE]
from osm_frame import Frame, load
from areas import CODE, DATA, SITE, WORLD
from ground import RECT
B = SITE['streets']; X0, Z0, W, H = RECT; field = np.asarray(Image.open(WORLD + '/field.webp').convert('RGB'))[..., 0] > 120; f = Frame(load('airfield')); things = json.load(open(WORLD + '/things.json')); out, seen, far = [], set(), 0
big = [shapely.LineString(np.array(r['p'], float).reshape(-1, 3)[:, :2]).buffer(r['n'] * 1.9 + 3) for r in json.load(open(WORLD + '/roads.json'))]
homes = [shapely.Polygon(np.array(b['p'], float).reshape(-1, 2)).buffer(0) for b in things['buildings']]; lots = [shapely.Polygon(np.array(l['p'], float).reshape(-1, 2)).buffer(-2) for l in json.load(open(WORLD + '/lots.json'))['lots']]
away = shapely.union_all([g for g in big + homes + lots if not g.is_empty])
field = nd.binary_opening(np.pad(field, 6), nd.generate_binary_structure(2, 1), iterations=5)[6:-6, 6:-6] if CODE == 'katl' else field  # Atlanta's survey counts the narrow road round the field as paving: a road goes on over that, and ends only at an apron or a taxiway
paved = lambda x, z: 0 <= x - X0 < W and 0 <= z - Z0 < H and field[int((z - Z0) / 2), int((x - X0) / 2)]
def runs(p):
    """The stretches off the paving."""
    n = max(2, int(p.length / 4)); q = [p.interpolate(i / n, normalized=True).coords[0] for i in range(n + 1)]; run, cut = [], False
    for x, z in [*q, (1e9, 1e9)]:
        if x < 1e8 and not paved(x, z): run.append((x, z)); continue
        island = CODE == 'katl' and cut and x < 1e8 and len(run) < 30  # a stub between two pieces of apron
        if len(run) > 4 and not island: yield shapely.LineString(run)
        run, cut = [], True
for e in load('service') + load('streets'):
    t = e.get('tags', {})
    if e['id'] in seen or len(e.get('geometry') or []) < 2 or t.get('tunnel') == 'yes' or t.get('bridge') in ('yes', 'viaduct') or t.get('covered') == 'yes' or t.get('service') in ('parking_aisle', 'drive-through') or int(t.get('layer', 0)) > 0 or t.get('surface') in ('gravel', 'unpaved', 'dirt', 'grass'): continue
    seen.add(e['id']); p = shapely.LineString([f(g['lat'], g['lon']) for g in e['geometry']])
    if not any(B[0] - 400 < x < B[1] + 200 and B[2] - 100 < z < B[3] + 100 for x, z in p.coords): continue
    if not any(B[0] < x < B[1] and B[2] < z < B[3] for x, z in p.coords) and t.get('highway') not in ('service', 'secondary_link', 'primary_link'): continue  # streets.json has it
    for r in runs(p):
        for q in shapely.get_parts(r.difference(away)):
            if q.geom_type == 'LineString' and q.length > 14: out.append({'p': [round(v * 10) for c in q.simplify(.4).coords for v in c]}); far += q.length
things['drives'] = out; json.dump(things, open(WORLD + '/things.json', 'w'), separators=(',', ':')); print(len(out), 'drives', round(far / 1000, 1), 'km')
