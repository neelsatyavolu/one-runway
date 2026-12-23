"""Authors data/ksan/network.json: taxiways, runway connectors and stands, in the runway frame.

Taxiway centrelines and connector shapes follow the FAA diagram and OpenStreetMap; the topology
(what joins what) is written by hand so that it stays clean. Stands come from OpenStreetMap.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from osm_frame import load, Frame, ROOT

# ---- taxiways: node -> position; edges as (from, to, letter, maxSpan, [bends])
N = {
 'B42': (42, 110), 'B242': (242, 110), 'B522': (522, 110), 'B650': (650, 110), 'B870': (870, 110), 'B990': (990, 110),
 'B1192': (1192, 110), 'B1263': (1263, 110), 'B1345': (1345, 110), 'B1497': (1497, 110), 'B1561': (1561, 110),
 'B1738': (1738, 110), 'B1864': (1864, 110), 'B1933': (1933, 110), 'B2045': (2045, 110), 'B2285': (2285, 110),
 'B2370': (2370, 110), 'B2670': (2670, 116),
 'A900': (900, 187), 'A990': (990, 187), 'A1192': (1192, 187), 'A1345': (1345, 187), 'A1497': (1497, 187),
 'A1632': (1632, 187), 'A1738': (1738, 187), 'A1864': (1864, 187), 'A2045': (2045, 187),
 'S1632': (1632, 384), 'S1320': (1320, 424),
 'P242': (242, 180), 'P42': (52, 182), 'P0': (8, 222), 'W400': (-6, 400), 'W450': (-66, 450), 'W260': (-164, 262),
 'M320': (242, 312), 'M420': (318, 421),
 'E380': (538, 372),
 'C1350': (1350, -122), 'C1561': (1561, -122), 'C1933': (1933, -122), 'C2165': (2165, -122), 'C2347': (2347, -122),
 'C2677': (2677, -122), 'C2740': (2740, -122),
 'F235': (1933, -225), 'F345': (1795, -345), 'F525': (1565, -525), 'H203': (2347, -203), 'H255': (2347, -258), 'J2610': (2612, -203),
}
E = [
 ('B42','B242','B',80,[]), ('B242','B522','B',80,[]), ('B522','B650','B',80,[]), ('B650','B870','B',80,[]), ('B870','B990','B',80,[]),
 ('B990','B1192','B',80,[]), ('B1192','B1263','B',80,[]), ('B1263','B1345','B',80,[]), ('B1345','B1497','B',80,[]),
 ('B1497','B1561','B',80,[]), ('B1561','B1738','B',80,[]), ('B1738','B1864','B',80,[]), ('B1864','B1933','B',80,[]),
 ('B1933','B2045','B',80,[]), ('B2045','B2285','B',80,[]), ('B2285','B2370','B',80,[]), ('B2370','B2670','B',80,[]),
 ('B2370','B2670','D',42,[(2492,212),(2520,232),(2548,232),(2600,190),(2628,152)]),
 ('B990','A990','A7',36.5,[]), ('B1192','A1192','A6',36.5,[]), ('B1345','A1345','A5',36.5,[]), ('B1497','A1497','A4',36.5,[]),
 ('B1738','A1738','A3',36.5,[]), ('B1864','A1864','A2',36.5,[]), ('B2045','A2045','A1',36.5,[]),
 ('A900','A990','A',36.5,[]), ('A990','A1192','A',36.5,[]), ('A1192','A1345','A',36.5,[]), ('A1345','A1497','A',36.5,[]),
 ('A1497','A1632','A',36.5,[]), ('A1632','A1738','A',36.5,[]), ('A1738','A1864','A',36.5,[]), ('A1864','A2045','A',36.5,[]),
 ('A1632','S1632','T1 south',36.5,[]), ('S1632','S1320','T1 south',36.5,[(1500,411)]),
 ('B242','P242','B9',80,[]), ('P242','P42','P',66,[]), ('B42','P42','B10',66,[]), ('P42','P0','P',66,[]),
 ('P0','W400','X',66,[(-32,290)]), ('W400','W450','X',66,[(-20,436)]), ('W450','W260','X',66,[(-126,410)]),
 ('W260','B42','X',66,[(-120,160)]),
 ('P242','M320','T2 centre',52,[]), ('M320','M420','T2 centre',52,[(290,392)]),
 ('B522','E380','T2 east',42,[(516,160),(521,290)]),
 ('C1350','C1561','C',66,[]), ('C1561','C1933','C',66,[]), ('C1933','C2165','C',66,[]), ('C2165','C2347','C',66,[]),
 ('C2347','C2677','C',66,[]), ('C2677','C2740','C',66,[]),
 ('C1933','F235','F',66,[]), ('F235','F345','F',66,[]), ('F345','F525','F',66,[]),
 ('C2347','H203','H',36.5,[]), ('H203','H255','H',36.5,[]), ('H203','J2610','J',36.5,[]), ('J2610','C2677','J',36.5,[]),
]
# ---- runway connectors. hold: the hold-short node. links: taxiway nodes it joins.
# exits/entries per runway end: a polyline between the centreline and the hold node.
# speed: how fast (m/s) the turn off the runway may be taken.
def square(x, s, back):  # a right-angled turn-off; back: where along the runway it starts, relative to x
    return [(x + back, 0), (x + back * .45, 7 * s), (x + back * .12, 24 * s), (x, 48 * s)]
K = {
 'B1': dict(hold=(2740, 80), links={'B2670': []}, entries={'27': [(2766, 48), (2764, 14), (2738, 0)]}, exits={'09': ([(2700, 0), (2745, 8), (2766, 36)], 8)}),
 'B2': dict(hold=(2285, 76), links={'B2285': []}, entries={'27': [(2284, 40), (2272, 10), (2244, 0)]}, exits={'09': ([(2180, 0), (2240, 14), (2276, 44)], 14)}),
 'B4': dict(hold=(1933, 76), links={'B1933': []}, entries={'27': [(1932, 40), (1920, 10), (1892, 0)]}, exits={'27': (square(1933, 1, 76), 9), '09': (square(1933, 1, -76), 9)}, cross='C4'),
 'B5': dict(hold=(1561, 76), links={'B1561': []}, entries={}, exits={'27': (square(1561, 1, 76), 9), '09': (square(1561, 1, -76), 9)}, cross='C5'),
 'B6': dict(hold=(1263, 74), links={'B1263': []}, entries={}, exits={'27': (square(1263, 1, 70), 9), '09': (square(1263, 1, -60), 8)}, cross='C6'),
 'B7': dict(hold=(928, 76), links={'B870': [], 'B990': []}, entries={}, exits={'27': ([(1080, 0), (1022, 7), (972, 34)], 20), '09': (square(928, 1, -60), 8)}),
 'B8': dict(hold=(592, 76), links={'B522': [], 'B650': []}, entries={}, exits={'27': ([(738, 0), (682, 7), (634, 34)], 20)}),
 'B9': dict(hold=(242, 76), links={'B242': []}, entries={'09': [(243, 40), (255, 10), (284, 0)]}, exits={'27': (square(242, 1, 60), 8)}),
 'B10': dict(hold=(42, 76), links={'B42': []}, entries={'09': [(43, 40), (54, 10), (80, 0)]}, exits={'27': (square(42, 1, 56), 7)}),
 'C1': dict(hold=(2800, -75), links={'C2740': []}, entries={'27': [(2822, -44), (2820, -12), (2794, 0)]}, exits={'09': ([(2742, 0), (2796, -7), (2822, -34)], 8)}),
 'C2': dict(hold=(2677, -76), links={'C2677': []}, entries={'27': [(2676, -40), (2664, -10), (2636, 0)]}, exits={'09': (square(2677, -1, -60), 8)}),
 'C3': dict(hold=(2165, -76), links={'C2165': []}, entries={'27': [(2164, -40), (2152, -10), (2124, 0)]}, exits={'09': (square(2165, -1, -76), 9)}),
 'C4': dict(hold=(1933, -76), links={'C1933': []}, entries={'27': [(1932, -40), (1920, -10), (1892, 0)]}, exits={'27': (square(1933, -1, 76), 9), '09': (square(1933, -1, -76), 9)}, cross='B4'),
 'C5': dict(hold=(1561, -76), links={'C1561': []}, entries={}, exits={'27': (square(1561, -1, 76), 9), '09': (square(1561, -1, -76), 9)}, cross='B5'),
 'C6': dict(hold=(1307, -76), links={'C1350': []}, entries={}, exits={'27': (square(1307, -1, 60), 8), '09': (square(1307, -1, -60), 9)}, cross='B6'),
}

# ---- stands
els = load('airfield'); F = Frame(els)
tag = lambda e: e.get('tags', {})
geo = lambda e: [tuple(F(p['lat'], p['lon'])) for p in e.get('geometry', [])]
term = [geo(e) for e in els if tag(e).get('aeroway') == 'terminal']
def seg_dist(p, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]; L = dx*dx + dz*dz
    t = 0 if L == 0 else max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / L))
    q = (a[0]+t*dx, a[1]+t*dz); return math.dist(p, q), q, t
def near_term(p): return min(seg_dist(p, r[i-1], r[i])[0] for r in term for i in range(1, len(r)))

stands = {}
WIDE = {'47': 66, '48': 66, '50': 52, '51': 66, '43': 42, '41': 38, '35': 42, '22': 42}
SKIP = {'50A', '20', '21', '22', '23', '25', '30', '35', '33', '34', '36', '46'}   # overlap a neighbour, or leave no room to push back
for e in els:
    if tag(e).get('aeroway') != 'parking_position': continue
    ref, g = tag(e).get('ref', ''), geo(e)
    if not ref.isdigit() or ref in SKIP or not 20 <= int(ref) <= 51: continue
    if near_term(g[0]) < near_term(g[-1]): g = g[::-1]
    stop = g[-1]
    back = next((p for p in reversed(g[:-1]) if math.dist(p, stop) > 12), g[0])
    if ref in stands and stands[ref]['len'] >= math.dist(g[0], stop): continue
    h = math.atan2(stop[1]-back[1], stop[0]-back[0])
    stands[ref] = dict(stop=stop, heading=h, span=WIDE.get(ref, 38), len=math.dist(g[0], stop), area='T2')
# Terminal 1: OpenStreetMap has its bridges but not its stands; the plane stands beside the bridge head
gates = {tag(e)['ref']: tuple(F(e['lat'], e['lon'])) for e in els if tag(e).get('aeroway') == 'gate' and tag(e).get('ref')}
for ref, gp in gates.items():
    if not ref.isdigit() or int(ref) < 101: continue
    br = [geo(e) for e in els if tag(e).get('aeroway') == 'jet_bridge']
    b = min(br, key=lambda r: min(math.dist(gp, r[0]), math.dist(gp, r[-1])))
    head = b[-1] if math.dist(gp, b[0]) < math.dist(gp, b[-1]) else b[0]
    north = gp[1] < 305
    x = head[0] - 4.5 if north else head[0] + 4.5
    stands[ref] = dict(stop=(round(x, 1), 257.0 if north else 352.0), heading=math.pi/2 if north else -math.pi/2, span=36.5, area='T1')
t1n = sorted((r for r in stands if stands[r]['area'] == 'T1' and stands[r]['heading'] > 0), key=lambda r: stands[r]['stop'][0])
t1s = sorted((r for r in stands if stands[r]['area'] == 'T1' and stands[r]['heading'] < 0), key=lambda r: stands[r]['stop'][0])
for row in (t1n, t1s):      # keep neighbours at least a 737's span and 4 m apart
    last = -1e9
    for r in list(row):
        x = stands[r]['stop'][0]
        if x < last + 40.5: x = last + 40.5 if last + 40.5 - x < 9 else None
        if x is None or x > 1535: stands.pop(r); continue
        stands[r]['stop'] = (round(x, 1), stands[r]['stop'][1]); last = x
for i, (x, z) in enumerate([(1606.4, -398.4), (1694.4, -327.4)]):   # cargo ramp
    stands[f'K{i+1}'] = dict(stop=(x, z), heading=math.radians(161), span=52, area='cargo')
for i, x in enumerate((2375, 2415, 2455)):                                # business jets
    stands[f'G{i+1}'] = dict(stop=(x, -262), heading=-math.pi/2, span=24, area='ga')

# each stand joins the taxiway network where its lead-in line meets a lane
LANES = {'T1': ('A', 'T1 south'), 'T2': ('X', 'P', 'T2 centre', 'T2 east', 'B9', 'B'), 'cargo': ('F',), 'ga': ('J',)}
def edge_pts(e): return [N[e[0]], *e[4], N[e[1]]]
lead = {}
for ref, s in stands.items():
    p, h = s['stop'], s['heading']; best = None
    dx, dz = -math.cos(h), -math.sin(h)     # straight back out of the stand
    for ei, e in enumerate(E):
        if e[2] not in LANES[s['area']]: continue
        pts = edge_pts(e)
        for i in range(1, len(pts)):
            a, b = pts[i-1], pts[i]
            # where the ray p + t d crosses a-b
            ex, ez = b[0]-a[0], b[1]-a[1]; det = dx*ez - dz*ex
            cand = []
            if abs(det) > 1e-6:
                t = ((a[0]-p[0])*ez - (a[1]-p[1])*ex) / det; u = ((a[0]-p[0])*dz - (a[1]-p[1])*dx) / det
                if 30 < t < 190 and 0 <= u <= 1: cand.append((t, (a[0]+u*ex, a[1]+u*ez)))
            out = (p[0] + dx*48, p[1] + dz*48)
            d, q, _ = seg_dist(out, a, b)
            ang = abs((math.atan2(q[1]-out[1], q[0]-out[0]) - math.atan2(dz, dx) + math.pi) % (2*math.pi) - math.pi)
            if d < 4 or ang < math.radians(75): cand.append((48 + d*1.25, q))
            for t, q in cand:
                if best is None or t < best[0]: best = (t, q, ei, i)
    if best is None: print('no lane for', ref); continue
    lead[ref] = best
# split the lanes where stands join them
by_edge = {}
for ref, (_, q, ei, i) in lead.items(): by_edge.setdefault(ei, []).append((i, q, ref))
edges = []
for ei, e in enumerate(E):
    if ei not in by_edge: edges.append(e); continue
    pts = edge_pts(e); order = sorted(by_edge[ei], key=lambda c: (c[0], math.dist(pts[c[0]-1], c[1])))
    cur, bends, last = e[0], [], 0
    prev_pt = N[e[0]]
    for i, q, ref in order:
        bends += pts[last+1:i]; last = i - 1
        ends = [k for k in (cur, e[1]) if math.dist(N[k], q) < 14]
        if ends: lead[ref] = (*lead[ref][:1], N[ends[0]], ends[0]); continue
        name = 'S' + ref if ref[0] not in 'KG' else ref
        name = 'n' + ref
        N[name] = (round(q[0], 1), round(q[1], 1))
        edges.append((cur, name, e[2], e[3], [b for b in bends])); bends = []
        lead[ref] = (lead[ref][0], q, name); cur = name
    bends += pts[last+1:-1]
    edges.append((cur, e[1], e[2], e[3], bends))
out = {'source': 'FAA airport diagram (public domain); (c) OpenStreetMap contributors, ODbL',
       'bearing': round(F.bearing, 2),
       'runways': [dict(id='09/27', low='09', high='27', origin=[0, 0], u=[1, 0], length=2865.4, width=61, thresholds={'27': 2865.4 - 1810*.3048, '09': 1000*.3048}, glide={'27': 3.5, '09': 3.3})],
       **json.load(open(os.path.join(ROOT, 'flows.json'))),
       'nodes': {k: [round(v[0], 1), round(v[1], 1)] for k, v in N.items()},
       'edges': [dict(a=a, b=b, via=v, span=s, bends=[list(q) for q in w]) for a, b, v, s, w in edges],
       'connectors': {k: dict(hold=v['hold'], links=list(v['links']), entries=v['entries'], exits={r: dict(path=p, speed=s) for r, (p, s) in v['exits'].items()}, cross=v.get('cross')) for k, v in K.items()},
       'stands': {r: dict(stop=[round(c, 1) for c in s['stop']], heading=round(s['heading'], 4), span=s['span'], area=s['area'], node=lead[r][2]) for r, s in sorted(stands.items()) if r in lead}}
json.dump(out, open(os.path.join(ROOT, 'network.json'), 'w'), indent=0)
print(len(N), 'nodes', len(edges), 'edges', len(out['stands']), 'stands')

if len(sys.argv) > 1:
    air = json.load(open(os.path.join(ROOT, 'airfield.json')))
    P = lambda r: ' '.join(f'{x},{z}' for x, z in r)
    o = ['<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="-250 -650 3250 1330" width="3250" height="1330"><rect x="-250" y="-650" width="3250" height="1330" fill="#8a9a6b"/>']
    o += [f'<polygon points="{P(r)}" fill="#c4c4be"/>' for r in air['pavement']] + ['<rect y="-30.5" width="2865" height="61" fill="#555"/>']
    o += [f'<polygon points="{P(r)}" fill="#a0523d88"/>' for r in term]
    for a, b, v, s, w in edges: o.append(f'<polyline points="{P([N[a], *w, N[b]])}" fill="none" stroke="#e8b000" stroke-width="3"/>')
    for k, v in K.items():
        o.append(f'<circle cx="{v["hold"][0]}" cy="{v["hold"][1]}" r="7" fill="red"/><text x="{v["hold"][0]+8}" y="{v["hold"][1]}" font-size="20">{k}</text>')
        for l in v['links']: o.append(f'<polyline points="{P([v["hold"], N[l]])}" stroke="#e8b000" stroke-width="3"/>')
        for q in v['entries'].values(): o.append(f'<polyline points="{P([v["hold"], *q])}" fill="none" stroke="#0bf" stroke-width="3"/>')
        for q, _ in v['exits'].values(): o.append(f'<polyline points="{P([*q, v["hold"]])}" fill="none" stroke="#f55" stroke-width="3"/>')
    for r, s in out['stands'].items():
        x, z = s['stop']; h = math.degrees(s['heading']); half = min(s['span'], 80) / 2; n = N[s['node']]
        L = {38: 40, 36.5: 40, 42: 44, 52: 55, 66: 66, 24: 20}.get(s['span'], 40)
        o.append(f'<g transform="translate({x},{z}) rotate({h})"><rect x="{-L}" y="-2" width="{L+4}" height="4" fill="#fff"/><polygon points="{-L*.35},0 {-L*.6},{-half} {-L*.68},{-half} {-L*.55},0 {-L*.68},{half} {-L*.6},{half}" fill="#fff"/></g><path d="M{x} {z}L{x-math.cos(math.radians(h))*48} {z-math.sin(math.radians(h))*48}L{n[0]} {n[1]}" stroke="#d0f" stroke-width="1.5" fill="none"/><text x="{x+5}" y="{z}" font-size="13" fill="#409">{r}</text>')
    for k, v in N.items(): o.append(f'<circle cx="{v[0]}" cy="{v[1]}" r="4" fill="#036"/>')
    open(sys.argv[1], 'w').write('\n'.join(o) + '</svg></body></html>')
