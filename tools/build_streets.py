"""Side streets under the flight path: public/world/streets.json, a list of x,z point runs in decimetres. Input: data/ksan/raw/streets.json (streets.overpassql)."""
import json, os, sys
from shapely.geometry import LineString
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS, SITE, DATA, WORLD, SFO
f = Frame(load('airfield')); out = []; seen = set()
for e in load('streets'):
    if e['id'] in seen or not e.get('geometry') or e.get('tags', {}).get('tunnel') == 'yes' or e.get('tags', {}).get('bridge') == 'yes': continue
    seen.add(e['id']); p = [f(g['lat'], g['lon']) for g in e['geometry']]
    if any(SITE['streets'][0] < x < SITE['streets'][1] and SITE['streets'][2] < z < SITE['streets'][3] for x, z in p) or not any((-3600 < x < 3000 and -3400 < z < 4300 if SFO else -4300 < x < 7700 and -1800 < z < 1600) for x, z in p): continue
    out.append([round(v * 10) for q in LineString(p).simplify(.5).coords for v in q])
path = os.path.join(WORLD, 'streets.json'); json.dump(out, open(path, 'w'), separators=(',', ':')); print(len(out), 'streets', os.path.getsize(path) // 1000, 'KB')
