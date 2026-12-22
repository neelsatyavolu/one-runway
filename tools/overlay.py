import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from osm_frame import *
els = load('airfield'); f = Frame(els)
print('runway in OSM', round(f.drawn, 1), 'm, true bearing', round(f.bearing, 2))
air = json.load(open(os.path.join(ROOT, 'airfield.json')))
o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-250 -650 3250 1330" width="3250" height="1330"><rect x="-250" y="-650" width="3250" height="1330" fill="#8a9a6b"/>']
P = lambda r: ' '.join(f'{x},{z}' for x, z in r)
o += [f'<polygon points="{P(r)}" fill="#c4c4be"/>' for r in air['pavement']]
o.append('<rect y="-30.5" width="2865" height="61" fill="#444"/>')
tag = lambda e: e.get('tags', {})
seen = set()
for e in els:
    a = tag(e).get('aeroway')
    g = [f(p['lat'], p['lon']) for p in e.get('geometry', [])]
    if a == 'terminal': o.append(f'<polygon points="{P(g)}" fill="#a0523d88"/>')
    elif a in ('taxiway', 'taxilane'):
        o.append(f'<polyline points="{P(g)}" fill="none" stroke="#e8b000" stroke-width="3"/>')
        m = g[len(g)//2]; r = tag(e).get('ref', '')
        if r and (r, round(m[0]/80)) not in seen: seen.add((r, round(m[0]/80))); o.append(f'<text x="{m[0]}" y="{m[1]}" font-size="20" fill="#06c">{r}</text>')
    elif a == 'parking_position':
        o.append(f'<polyline points="{P(g)}" fill="none" stroke="#d0f" stroke-width="3"/><circle cx="{g[-1][0]}" cy="{g[-1][1]}" r="4" fill="#d0f"/><text x="{g[-1][0]}" y="{g[-1][1]}" font-size="13" fill="#409">{tag(e).get("ref","")}</text>')
    elif a == 'jet_bridge': o.append(f'<polyline points="{P(g)}" fill="none" stroke="#f40" stroke-width="3"/>')
    elif a == 'gate':
        x, z = f(e['lat'], e['lon']); o.append(f'<text x="{x}" y="{z}" font-size="12" fill="#900">{tag(e).get("ref","")}</text>')
    elif a == 'holding_position':
        x, z = f(e['lat'], e['lon']); o.append(f'<circle cx="{x}" cy="{z}" r="6" fill="red"/>')
for x in range(-200, 3001, 100): o.append(f'<path d="M{x} -650V680" stroke="#0004" stroke-width=".7"/><text x="{x+2}" y="-632" font-size="20">{x}</text>')
for z in range(-600, 681, 100): o.append(f'<path d="M-250 {z}H3000" stroke="#0004" stroke-width=".7"/><text x="-248" y="{z-3}" font-size="20">{z}</text>')
open(sys.argv[1], 'w').write('<html><body style="margin:0">' + '\n'.join(o) + '</svg></body></html>')
