"""Main roads near the airport, joined into long one-way lanes for the cars: public/world/roads.json"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import AREAS, SITE, DATA, WORLD, SFO
f = Frame(load('airfield')); ways = []
for e in (e for e in load('context') if 'highway' in e.get('tags', {})):
    t = e.get('tags', {})
    if t.get('tunnel') == 'yes' or not e.get('geometry'): continue
    p = [f(g['lat'], g['lon']) for g in e['geometry']]
    if not any((-3300 < x < 2600 and -3600 < z < 4300 if SFO else -1500 < x < 6500 and -3200 < z < 2600) for x, z in p): continue
    kind = t['highway']; one = t.get('oneway') == 'yes' or kind.startswith('motorway')
    lanes = int(t['lanes'].split(';')[0]) if t.get('lanes', '')[:1].isdigit() else (4 if kind == 'motorway' else 2 if one else 4)
    try: layer = int(t.get('layer', 0))
    except ValueError: layer = 0
    ways.append(dict(p=p, one=one, n=max(1, lanes if one else round(lanes / 2)), v={'motorway': 28, 'trunk': 22}.get(kind, 12 if kind in ('primary', 'secondary') else 16), up=6.5 * max(0, layer) if t.get('bridge') else 0, kind=kind, name=t.get('name', t.get('ref', ''))))
# join ways that carry on into each other
starts = {}
for i, w in enumerate(ways): starts.setdefault(tuple(w['p'][0]), []).append(i)
used, out = set(), []
def key(w): return (w['one'], w['kind'])
ends = {tuple(w['p'][-1]) for w in ways}
for i in sorted(range(len(ways)), key=lambda i: tuple(ways[i]['p'][0]) in ends):
    if i in used: continue
    used.add(i); w = ways[i]; pts = [[*p, w['up']] for p in w['p']]; last = w
    while True:
        nxt = [j for j in starts.get(tuple(last['p'][-1]), []) if j not in used and key(ways[j]) == key(w)]
        if not nxt: break
        j = nxt[0]; used.add(j); last = ways[j]; pts += [[*p, last['up']] for p in last['p'][1:]]
    L = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
    if L > 160: out.append(dict(p=[round(v, 1) for q in pts for v in q], n=w['n'], one=w['one'], v=w['v']))
path = os.path.join(WORLD, 'roads.json'); json.dump(out, open(path, 'w'), separators=(',', ':'))
print(len(ways), 'ways', len(out), 'roads', sum(len(o['p']) for o in out) // 3, 'points', os.path.getsize(path) // 1024, 'KB')
