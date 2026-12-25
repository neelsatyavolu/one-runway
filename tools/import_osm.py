"""data/<airport>/raw from OpenStreetMap extracts already on disk: AIRPORT=ksfo import_osm.py <folder with aeroway, buildings, landscape, structures, transport .json>.
Sorts them into the same files San Diego has, so the other tools can read any airport."""
import json, math, os, sys
CODE = os.environ['AIRPORT']; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame
SRC, OUT = sys.argv[1], os.path.join(HERE, '..', 'data', CODE, 'raw'); os.makedirs(OUT, exist_ok=True); f = Frame([])
(X0, X1, Z0, Z1), ABOUT = {'ksfo': ((-400, 3900, -1300, 2000), (1800, 400)), 'katl': ((-1200, 3600, -900, 3700), (1200, 900))}[CODE]
def rings(parts):
    parts = list(parts)
    while parts:
        g = parts.pop()
        while g[0] != g[-1]:
            i = next((i for i, q in enumerate(parts) if g[-1] in (q[0], q[-1])), None)
            if i is None: break
            q = parts.pop(i); g = g + (q[1:] if q[0] == g[-1] else q[-2::-1])
        if len(g) > 3 and g[0] == g[-1]: yield g
def read(n):
    for e in json.load(open(f'{SRC}/{n}.json'))['elements']:
        if e['type'] == 'relation':  # its outer rings, each as a way; a ring can come in several pieces
            parts = [g for g in ([p for p in m.get('geometry') or [] if p] for m in e.get('members', []) if m.get('role') == 'outer') if len(g) > 1]
            for i, g in enumerate(rings(parts)): yield {'type': 'way', 'id': f"r{e['id']}-{i}", 'geometry': g, 'tags': e.get('tags', {})}
        else: yield {k: e[k] for k in ('type', 'id', 'geometry', 'tags', 'lat', 'lon') if k in e}
def mid(e):
    if 'lat' in e: return f(e['lat'], e['lon'])
    g = [p for p in e.get('geometry') or [] if p]; return f(sum(p['lat'] for p in g) / len(g), sum(p['lon'] for p in g) / len(g)) if g else [1e9, 1e9]
def save(n, l): json.dump({'elements': l}, open(f'{OUT}/{n}.json', 'w')); print(n, len(l))
tag = lambda e, k: e.get('tags', {}).get(k)
air, houses, land, more, roads = map(lambda n: list(read(n)), ('aeroway', 'buildings', 'landscape', 'structures', 'transport'))
seen = set(); every = [e for e in houses + more if tag(e, 'building') and not (e['id'] in seen or seen.add(e['id']))]
site = lambda e: X0 < mid(e)[0] < X1 and Z0 < mid(e)[1] < Z1
save('airfield', air + [e for e in every if site(e)] + [e for e in land + more if tag(e, 'man_made') and site(e)])
save('context', [e for e in land if tag(e, 'natural') in ('coastline', 'water', 'beach', 'sand') or tag(e, 'leisure') in ('park', 'marina', 'golf_course')]
     + [e for e in every if not site(e) and (tag(e, 'height') or tag(e, 'building:levels')) and math.dist(mid(e), ABOUT) < 7000]
     + [e for e in roads if tag(e, 'highway') in ('motorway', 'motorway_link', 'trunk', 'primary', 'secondary')])
save('homes', [e for e in every if not site(e)])
save('streets', [e for e in roads if tag(e, 'highway') in ('residential', 'tertiary', 'unclassified', 'living_street')])
save('service', [e for e in roads if tag(e, 'highway') in ('service', 'primary_link', 'secondary_link', 'tertiary') and site(e)])
save('rail', [e for e in roads if tag(e, 'railway') in ('monorail', 'subway', 'rail')])
save('lots', [e for e in more + land if tag(e, 'amenity') == 'parking' and tag(e, 'parking') not in ('multi-storey', 'underground', 'rooftop') or tag(e, 'leisure') in ('pitch', 'park', 'garden') or tag(e, 'landuse') == 'grass'])
