"""Where the freeways and the shore run near a surveyed field, a point every 150 m or so, for the background sounds.
  AIRPORT=ksfo|katl python3 tools/build_noises.py   -> data/<icao>/noises.json"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_frame import ROOT, Frame, load
frame = Frame(load('airfield')); BOX = (-1500, 5000, -1800, 3200)
def thin(ways, every):
    out, taken = [], set()
    for e in ways:
        pts = [frame(g['lat'], g['lon']) for g in e.get('geometry', [])]
        for a, b in zip(pts, pts[1:]):
            n = max(1, int(math.dist(a, b) // 40))
            for i in range(n):
                p = [a[k] + (b[k] - a[k]) * i / n for k in (0, 1)]; cell = (round(p[0] / every), round(p[1] / every))
                if BOX[0] < p[0] < BOX[1] and BOX[2] < p[1] < BOX[3] and cell not in taken: taken.add(cell); out.append([round(p[0]), round(p[1])])
    return out
near = load('context'); tag = lambda e, k: e.get('tags', {}).get(k, '')
road = thin([e for e in near if tag(e, 'highway') == 'motorway' and (ROOT.endswith('katl') or 'US 101' in tag(e, 'ref'))], 150)
shore = thin([e for e in near if tag(e, 'natural') == 'coastline'], 150)
json.dump({'road': road, 'shore': shore}, open(os.path.join(ROOT, 'noises.json'), 'w'), separators=(',', ':')); print(len(road), 'road', len(shore), 'shore')
