"""Authors data/katl/network.json: the north side of Atlanta, which has a tower crew of its own: 26R lands, 26L takes off.
Laid out along 8L/26R (see osm_frame.py). Centrelines, hold lines and stands come from OpenStreetMap, runway ends from the
FAA's NASR data; what joins what is written by hand. Usage: build_network_atl.py [picture.png] [z of the last gate]"""
import json, math, os, sys
os.environ['AIRPORT'] = 'katl'; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_frame import load, Frame, ROOT
S26 = 304.6   # 26L lies this far south of 26R
LAST = float(sys.argv[2]) if len(sys.argv) > 2 else 1010
N = {
 # B, between the runways, and V, which goes round behind the start of 8R
 'B34': (34, 133), 'B150': (150, 121), 'B435': (435, 121), 'B601': (601, 182), 'B950': (950, 182), 'B1451': (1451, 182), 'B1543': (1543, 182), 'B1899': (1899, 182), 'B2160': (2160, 182), 'B2382': (2382, 182), 'B2634': (2634, 121), 'B2725': (2725, 121),
 # E and F, along the ramps
 'E-131': (-131, 504), 'E76': (76, 476), 'E165': (165, 462), 'E442': (442, 456), 'E746': (746, 456), 'E1040': (1040, 456), 'E1452': (1452, 456), 'E1543': (1543, 456), 'E1628': (1628, 456), 'E2149': (2149, 456), 'E2834': (2834, 456),
 'F-197': (-197, 600), 'F-137': (-137, 590), 'F107': (107, 557), 'F168': (168, 551), 'F411': (411, 548), 'F442': (442, 548), 'F472': (472, 548), 'F716': (716, 548), 'F746': (746, 548), 'F777': (777, 548), 'F1016': (1016, 547), 'F1051': (1051, 544), 'F1084': (1084, 541), 'F1452': (1452, 537), 'F1543': (1543, 530), 'F1628': (1628, 505),
 'D766': (1543, 766), 'D840': (1541, 840), 'G766': (1602, 755), 'D1168': (1538, 1168), 'P1208': (1587, 1208), 'P1172': (1628, 1172), 'P945': (1628, 943), 'P1330': (1628, 1330),
 'R6a': (1377, 748), 'R6b': (1377, 812), 'R6n': (1377, 640),
 # where the ways that crews are not sent by themselves leave the others
 'B267': (267, 121), 'B383': (383, 121), 'B658': (658, 182), 'B768': (768, 182), 'E639': (639, 456), 'F76': (76, 561),
 # A, north of both, and the ramps along it
 'A15': (15, -75), 'A416': (416, -183), 'A654': (654, -123), 'A841': (841, -123), 'A1217': (1217, -123), 'A1451': (1451, -123), 'A1543': (1543, -123), 'A1604': (1604, -123), 'A1985': (1985, -123), 'A2094': (2094, -123), 'A2725': (2725, -124),
 'C722': (722, -280), 'C1217': (1217, -233), 'J1604': (1604, -185), 'J1515': (1515, -228),
}
LANE = {'1W': -197, '1E': -137, '2W': 107, '2E': 168, '3W': 411, '3E': 472, '4W': 716, '4E': 777, '5W': 1016, '5E': 1084}
SPAN = {'5E': 66, '5W': 52}
FOOT = LAST + 45   # the lanes go on to the south runways, but that is the other crew's end
for k, x in LANE.items(): N['x' + k] = (x, FOOT)
V = [(-12, 172), (-49, 186), (-327, 189), (-355, 205), (-396, 260), (-402, 287), (-400, 333), (-357, 407), (-330, 419), (-232, 422), (-147, 478)]
E = [
 ('B34', 'B150', 'B', 80, [(73, 120)]), ('B150', 'B267', 'B', 80, []), ('B267', 'B383', 'B', 80, []), ('B383', 'B435', 'B', 80, []), ('B435', 'B601', 'B', 80, [(478, 130), (556, 172)]), ('B601', 'B658', 'B', 80, []), ('B658', 'B768', 'B', 80, []), ('B768', 'B950', 'B', 80, []), ('B950', 'B1451', 'B', 80, []), ('B1451', 'B1543', 'B', 80, []), ('B1543', 'B1899', 'B', 80, []), ('B1899', 'B2160', 'B', 80, []), ('B2160', 'B2382', 'B', 80, []),
 ('B2382', 'B2634', 'B', 80, [(2420, 175), (2499, 132), (2535, 122)]), ('B2634', 'B2725', 'B', 80, []), ('B34', 'E-131', 'V', 80, V),
 ('E-131', 'E76', 'E', 80, []), ('E76', 'E165', 'E', 80, []), ('E165', 'E442', 'E', 80, [(214, 456)]), ('E442', 'E639', 'E', 80, []), ('E639', 'E746', 'E', 80, []), ('E746', 'E1040', 'E', 80, []), ('E1040', 'E1452', 'E', 80, []), ('E1452', 'E1543', 'E', 80, []), ('E1543', 'E1628', 'E', 80, []), ('E1628', 'E2149', 'E', 80, []), ('E2149', 'E2834', 'E', 80, []),
 ('F-197', 'F-137', 'F', 66, []), ('F-137', 'F76', 'F', 66, [(59, 562)]), ('F76', 'F107', 'F', 66, []), ('F107', 'F168', 'F', 66, []), ('F168', 'F411', 'F', 66, [(195, 548)]), ('F411', 'F442', 'F', 66, []), ('F442', 'F472', 'F', 66, []), ('F472', 'F716', 'F', 66, []), ('F716', 'F746', 'F', 66, []), ('F746', 'F777', 'F', 66, []), ('F777', 'F1016', 'F', 66, []),
 ('F1016', 'F1051', 'F', 66, []), ('F1051', 'F1084', 'F', 66, []), ('F1084', 'F1452', 'F', 66, [(1125, 538)]), ('F1452', 'F1543', 'F', 66, [(1512, 537)]), ('F1543', 'E1628', 'F', 66, []),
 ('E-131', 'F-137', 'F1', 66, [(-131, 536)]), ('E165', 'F168', 'F2', 66, [(158, 488), (158, 513)]), ('E442', 'F442', 'F3', 66, []), ('E746', 'F746', 'F4', 66, []), ('E1040', 'F1051', 'F5', 66, [(1049, 503)]), ('E1452', 'F1452', 'C', 66, []), ('E1543', 'F1543', 'D', 80, []), ('E1628', 'F1628', 'G', 80, []),
 ('F1543', 'D766', 'D', 80, []), ('F1628', 'G766', 'G', 80, [(1628, 690), (1624, 717), (1612, 743)]), ('G766', 'D766', 'G', 80, [(1578, 765)]), ('D766', 'D840', 'D', 80, []), ('D840', 'D1168', 'D', 80, []), ('D1168', 'P1208', '8', 66, [(1543, 1185), (1554, 1198), (1570, 1207)]), ('P1208', 'P1172', '8', 66, [(1615, 1198)]), ('P1172', 'P945', '8', 66, []), ('P1208', 'P1330', '8', 66, [(1615, 1219), (1628, 1245)]),
 ('D766', 'R6a', '6', 66, [(1492, 766), (1407, 763), (1387, 758)]), ('D840', 'R6b', '6', 66, [(1492, 840), (1415, 840), (1388, 830)]), ('R6a', 'R6b', '6', 66, []), ('R6a', 'R6n', '6', 66, []),
 ('A15', 'A416', 'A', 80, [(31, -124), (50, -148), (75, -167), (103, -179), (134, -184)]), ('A416', 'A654', 'A', 80, [(450, -173), (514, -133), (562, -123)]), ('A654', 'A841', 'A', 80, []), ('A841', 'A1217', 'A', 80, []), ('A1217', 'A1451', 'A', 80, []), ('A1451', 'A1543', 'A', 80, []), ('A1543', 'A1604', 'A', 80, []), ('A1604', 'A1985', 'A', 80, []), ('A1985', 'A2094', 'A', 80, []),
 ('A2094', 'A2725', 'A', 80, [(2164, -131), (2253, -170), (2311, -183), (2672, -183), (2700, -171), (2720, -145)]),
 ('A654', 'C722', 'A3', 66, [(654, -200), (658, -231), (674, -253), (702, -275)]), ('C722', 'C1217', 'A5', 66, [(1173, -280), (1202, -266), (1214, -250)]), ('C1217', 'A1217', 'A5', 66, []), ('A1604', 'J1604', 'A7', 38, []), ('J1604', 'J1515', 'A7', 38, [(1595, -210), (1576, -225)]),
]
for k, x in LANE.items(): E.append((f'F{x}', 'x' + k, k, SPAN.get(k, 52), []))
# real taxiways that a crew is not sent along by itself: they are the controller's to use
E_SPARE = [('E76', 'F76', 'H', 66, []), ('E-131', 'F-197', 'F1', 66, [(-175, 514), (-190, 524), (-197, 548)])]
R, L = '08L/26R', '08R/26L'
K = {
 # off 26R to the south; H and the far end of A cross at the ends of the runway, C and D in the middle
 'B5': dict(line=R, hold=(1014, 90), out=(-60, 36), links=['B950'], way={'B950': [(969, 120), (952, 149)]}, exits={'26R': ([(1284, 0), (1161, 23), (1068, 62)], 25)}),
 'B3': dict(line=R, hold=(552, 87), out=(-88, 46), links=['B435'], way={'B435': [(511, 108), (478, 116)]}, exits={'26R': ([(802, 0), (666, 33), (619, 52)], 25)}),
 'B1': dict(line=R, hold=(151, 88), links=['B150'], exits={'26R': ([(209, 0), (181, 8), (165, 23), (155, 42)], 9)}),
 'H.m': dict(line=R, hold=(22, 90), links=['B34'], cross='H.n', exits={'26R': ([(72, 0), (40, 7), (22, 26), (17, 50)], 9)}), 'H.n': dict(line=R, hold=(15, -90), links=['A15'], cross='H.m'),
 'A4': dict(line=R, hold=(893, -91), out=(-88, -80), links=['A841'], way={'A841': [(876, -107)]}, exits={'26R': ([(1024, 0), (964, -24)], 20)}),
 # and off 8L
 'B7': dict(line=R, hold=(1682, 88), out=(86, 50), links=['B1899'], way={'B1899': [(1805, 159), (1858, 176)]}, exits={'08L': ([(1412, 0), (1496, 12), (1581, 37), (1646, 67)], 25)}),
 'B11': dict(line=R, hold=(2130, 90), out=(86, 48), links=['B2382', 'B2160'], way={'B2382': [(2262, 164), (2304, 177)], 'B2160': [(2149, 118), (2160, 146)]}, exits={'08L': ([(1875, 0), (1951, 14), (2007, 30), (2108, 78)], 25)}),
 'B13': dict(line=R, hold=(2632, 88), links=['B2634'], exits={'08L': ([(2579, 0), (2601, 6), (2618, 20), (2631, 39)], 9)}),
 'B15': dict(line=R, hold=(2725, 88), links=['B2725'], cross='A.e', exits={'08L': ([(2676, 0), (2709, 16), (2725, 48)], 9)}), 'A.e': dict(line=R, hold=(2725, -90), links=['A2725'], cross='B15'),
 'A6': dict(line=R, hold=(2015, -91), links=['A1985'], way={'A1985': [(2011, -109), (2001, -120)]}, exits={'08L': ([(1918, 0), (1960, -14), (1992, -35), (2010, -61)], 17)}),
 'C.n': dict(line=R, hold=(1451, -90), links=['A1451'], cross='C.m'), 'C.m': dict(line=R, hold=(1451, 88), links=['B1451'], cross='C.n'), 'D.n': dict(line=R, hold=(1543, -90), links=['A1543'], cross='D.m'), 'D.m': dict(line=R, hold=(1543, 88), links=['B1543'], cross='D.n'),
 # over 26L
 'C.o': dict(line=L, hold=(1451, 215), links=['B1451'], cross='C.s'), 'C.s': dict(line=L, hold=(1452, 392), links=['E1452'], cross='C.o'), 'D.o': dict(line=L, hold=(1543, 215), links=['B1543'], cross='D.s'), 'D.s': dict(line=L, hold=(1543, 392), links=['E1543'], cross='D.o'),
 'H.o': dict(line=L, hold=(72, 213), links=['B34'], way={'B34': [(60, 176)]}, cross='H.s', entries={'08R': [(76, 245), (84, 268), (98, 286), (138, S26)]}), 'H.s': dict(line=L, hold=(76, 392), links=['E76'], cross='H.o', entries={'08R': [(76, 367), (82, 346), (94, 327), (114, 312), (138, S26)]}),
 'E1': dict(line=L, hold=(207, 388), out=(-45, 79), links=['E165'], cross='B2', spare=['B2'], entries={'08R': [(232, 344), (246, 326), (264, 312), (300, S26)]}),
 'B10': dict(line=L, hold=(2139, 215), links=['B2160'], cross='E11', over=[(2113, 262), (2109, 300), (2113, 341), (2134, 360), (2160, 372)]), 'E11': dict(line=L, hold=(2178, 392), links=['E2149'], way={'E2149': [(2185, 416), (2178, 440), (2163, 453)]}, cross='B10'),
 # three more ways over it, west of the others
 'B2': dict(line=L, hold=(306, 216), out=(50, -86), links=['B383', 'B267'], way={'B383': [(313, 203), (354, 136), (366, 126)], 'B267': [(316, 194), (318, 170), (303, 139), (286, 127)]}, cross='E1', over=[(271, 276), (249, 314), (226, 353)], spare=['B383', 'B267', 'E1']),
 'B4': dict(line=L, hold=(712, 222), links=['B768', 'B658'], way={'B768': [(717, 214), (730, 200), (747, 188)], 'B658': [(707, 214), (695, 200), (678, 188)]}, cross='E3', over=[(711, 304), (704, 319)], spare=['B768', 'B658', 'E3']), 'E3': dict(line=L, hold=(586, 392), out=(-87, 50), links=['E442', 'E639'], way={'E442': [(510, 436), (481, 449)], 'E639': [(601, 401), (600, 414), (610, 439), (620, 449)]}, cross='B4', spare=['E442', 'E639', 'B4']),
 'B6': dict(line=L, hold=(950, 217), links=['B950'], cross='E5', over=[(951, 304)], spare=['B950', 'E5']), 'E5': dict(line=L, hold=(995, 391), out=(44, 87), links=['E1040'], way={'E1040': [(1022, 441)]}, cross='B6', spare=['E1040', 'B6']),
 # on to 26L; what came in on 8L crosses here behind the takeoffs from the other end
 'E': dict(line=L, hold=(3090, 392), links=['E2834'], cross='B', way={'E2834': [(3081, 408), (3067, 420), (3050, 426), (2915, 427)]}, entries={'26L': [(3090, 371), (3084, 345), (3064, 318), (3027, S26)]}),
 'E13': dict(line=L, hold=(2874, 390), links=['E2834'], way={'E2834': [(2871, 428), (2856, 447)]}, entries={'26L': [(2874, 361), (2867, 340), (2855, 323), (2837, 310), (2816, S26)]}),
 'B': dict(line=L, hold=(3090, 215), links=['B2725'], cross='E', way={'B2725': [(3088, 164), (3067, 134), (3032, 121)]}, entries={'26L': [(3090, 248), (3082, 272), (3065, 290), (3024, S26)]}),
}
# ---- stands: where the lead-in line stops, and the lane it comes off
els = load('airfield'); F = Frame(els); tag = lambda e, k: e.get('tags', {}).get(k)
geo = lambda e: [tuple(F(p['lat'], p['lon'])) for p in e.get('geometry', []) if p]
term = [g for g in (geo(e) for e in els if tag(e, 'aeroway') == 'terminal') if len(g) > 3]
def seg(p, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]; k = dx*dx + dz*dz; t = 0 if k == 0 else max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / k)); q = (a[0]+t*dx, a[1]+t*dz); return math.dist(p, q), q
near = lambda p: min(seg(p, r[i-1], r[i])[0] for r in term for i in range(1, len(r)))
pts_of = lambda e: [N[e[0]], *e[4], N[e[1]]]
OF = {'T': ['1W'], 'A': ['1E', '2W'], 'B': ['2E', '3W'], 'C': ['3E', '4W'], 'D': ['4E', '5W'], 'E': ['5E', '6'], 'F': ['8']}   # the lanes beside each concourse
WIDE = {'E': 66, 'F': 66}; SMALLER = {'F14': 38, 'F12': 42, 'E35': 52, 'F4': 61}   # little lane behind them to back out along
r1 = lambda p: [round(v, 1) for v in p]
stands, at, south = {}, {}, {}
for e in els:
    ref = tag(e, 'ref') or ''
    if tag(e, 'aeroway') != 'parking_position' or ref[:1] not in OF or not ref[1:].isdigit(): continue
    g = geo(e)
    if len(g) < 2: continue
    if near(g[0]) < near(g[-1]): g = g[::-1]
    stop = g[-1]; back = next((p for p in reversed(g[:-1]) if math.dist(p, stop) > 14), g[0]); h = math.atan2(stop[1]-back[1], stop[0]-back[0]); d = (-math.cos(h), -math.sin(h))
    if near(stop) > 45: continue
    if stop[1] > (1300 if ref[0] == 'F' else LAST): south[ref] = (stop, h); continue   # the other tower crew's
    best = None
    for ei, ed in enumerate(E):
        if ed[2] not in OF[ref[0]]: continue
        p = pts_of(ed)
        for i in range(1, len(p)):
            out = (stop[0] + d[0]*58, stop[1] + d[1]*58); m, q = seg(out, p[i-1], p[i])
            turn = abs((math.atan2(q[1]-stop[1], q[0]-stop[0]) - math.atan2(d[1], d[0]) + math.pi) % (2*math.pi) - math.pi)
            if math.dist(q, stop) > 42 and turn < .8 and (best is None or m < best[0]): best = (m, q, ei, i)
    if ref == 'F14': best = (0, (1628, 985), *best[2:])   # at the end of its lane: it backs out to the north
    if best is None or best[0] > 75: print('no lane for', ref, [round(v) for v in stop], best and round(best[0])); continue
    stands[ref] = dict(stop=stop, heading=h, span=SMALLER.get(ref, WIDE.get(ref[0], 36.5)), area=ref[0]); at[ref] = best[1:]
SIZES = (66, 61, 52, 42, 38, 36.5)
def body(s, span):
    x, z = s['stop']; c, n = math.cos(s['heading']), math.sin(s['heading']); k = {36.5: 40, 38: 46, 42: 48, 52: 58, 61: 64, 66: 70}[span]; w = k * .46
    return [(x - c*u, z - n*u, 2.6) for u in range(-4, k, 5)] + [(x - c*(w + abs(q)*k*.16) - n*q*span/2, z - n*(w + abs(q)*k*.16) + c*q*span/2, 1.5) for q in (-1, -.8, -.6, -.4, .4, .6, .8, 1)]
def hit(a, sa, b, sb, room=1.6): return any(math.dist(p[:2], q[:2]) < p[2] + q[2] + room for p in body(a, sa) for q in body(b, sb))
kept = []
for ref in sorted(stands, key=lambda r: (r[0] not in WIDE, r[0], int(r[1:]) % 2, int(r[1:]))):
    s = stands[ref]; ok = next((w for w in SIZES if w <= s['span'] and not any(hit(s, w, stands[k], stands[k]['span']) for k in kept)), None)
    if ok is None: print('no room at', ref); continue
    s['span'] = ok; kept.append(ref)
for ref in kept:   # room for a bigger plane where the neighbours leave it
    s = stands[ref]
    if ref in SMALLER: continue
    for w in (52, 42, 38):
        if w <= s['span'] or w > E[at[ref][1]][3]: continue
        if not any(hit(s, w, stands[k], stands[k]['span']) for k in kept if k != ref): s['span'] = w; break
stands = {r: stands[r] for r in kept}
# at two in three of the other crew's gates a plane stands all day, well clear of the next one and of ours: scenery
closed = []
for i, (ref, (stop, h)) in enumerate(sorted(south.items(), key=lambda q: (q[0][0], int(q[0][1:]) % 2, int(q[0][1:])))):
    room = 58 if ref[0] in 'EF' else 40
    if i % 3 != 1 and all(math.dist(stop, c['stop']) > room for c in closed) and all(math.dist(stop, s['stop']) > (s['span'] + room) / 2 + 6 for s in stands.values()): closed.append(dict(id=ref, stop=r1(stop), heading=round(h, 4)))
by = {}
for ref in kept: q, ei, i = at[ref]; by.setdefault(ei, []).append((i, q, ref))
edges, name = [], {}
for ei, e in enumerate(E):
    if ei not in by: edges.append(e); continue
    p = pts_of(e); cur, bends, last = e[0], [], 0
    for i, q, ref in sorted(by[ei], key=lambda c: (c[0], math.dist(p[c[0]-1], c[1]))):
        bends += p[last+1:i]; last = max(last, i - 1); ends = [k for k in (cur, e[1]) if math.dist(N[k], q) < 14]
        if ends: name[ref] = ends[0]; continue
        k = 'n' + ref; N[k] = q; edges.append((cur, k, e[2], e[3], list(bends))); bends = []; name[ref] = k; cur = k
    bends += p[last+1:-1]; edges.append((cur, e[1], e[2], e[3], bends))
# freight on the north ramp, business jets by the terminal of their own
for ref, stop, h, span, area, node, x, z in (('X1', (733, -196), math.pi/2, 52, 'cargo', 'nX1', 733, -280), ('X2', (825, -196), math.pi/2, 52, 'cargo', 'nX2', 825, -280), ('X3', (917, -196), math.pi/2, 52, 'cargo', 'nX3', 917, -280), ('X4', (1009, -196), math.pi/2, 52, 'cargo', 'nX4', 1009, -280)):
    stands[ref] = dict(stop=stop, heading=h, span=span, area=area); N[node] = (x, z); name[ref] = node
i = next(i for i, e in enumerate(edges) if e[0] == 'C722'); edges[i:i+1] = [('C722', 'nX1', 'A5', 66, []), ('nX1', 'nX2', 'A5', 66, []), ('nX2', 'nX3', 'A5', 66, []), ('nX3', 'nX4', 'A5', 66, []), ('nX4', 'C1217', 'A5', 66, [(1173, -280), (1202, -266), (1214, -250)])]
for k, x in (('S1', 1515), ('S2', 1480), ('S3', 1445)): stands[k] = dict(stop=(x, -276), heading=-math.pi/2, span=24, area='ga'); N['n' + k] = (x, -228); name[k] = 'n' + k
N['J1410'] = (1410, -228); edges += [('J1515', 'nS2', 'A7', 38, []), ('nS2', 'nS3', 'A7', 38, []), ('nS3', 'J1410', 'A7', 38, [])]; N.pop('nS1'); name['S1'] = 'J1515'
edges = [(*e[:4], [b for b in e[4] if min(math.dist(b, N[e[0]]), math.dist(b, N[e[1]])) > 1]) for e in edges]   # a stand at a corner of its lane leaves the corner twice
west = dict(arrive=['26R'], depart=['26L'], leave={'26L': [-.3, 0, .35]}, turnsTo='east', spots=[dict(at='E', end='26L', **{'from': 1}), dict(at='E13', end='26L', **{'from': 1}), dict(at='B', end='26L', **{'from': -1})])
east = dict(arrive=['08L'], depart=['08R'], leave={'08R': [-.35, 0, .3]}, turnsTo='west', spots=[dict(at='H.s', end='08R', **{'from': 1}), dict(at='E1', end='08R', **{'from': 1}), dict(at='H.o', end='08R', **{'from': -1})])
out = {'source': 'FAA NASR 26 Nov 2026 (public domain); (c) OpenStreetMap contributors, ODbL', 'bearing': round(F.bearing, 2),
 'runways': [dict(id=R, low='08L', high='26R', origin=[0, 0], u=[1, 0], length=2743.2, width=45.7, thresholds={'26R': 2743.2, '08L': 0}, glide={'26R': 3.0, '08L': 3.0}),
             dict(id=L, low='08R', high='26L', origin=[61.5, S26], u=[1, 0], length=3047.7, width=45.7, thresholds={'26L': 3047.7, '08R': 0}, glide={'26L': 3.0, '08R': 3.0})],
 'flows': {'west': west, 'east': east}, 'around': True, 'closed': closed, 'tastes': [{}, {'V': .4}, {'E': .6}, {'F': .6}, {'V': 4}, {'C': .4, 'D': 2}, {'D': .4, 'C': 2}],
 'nodes': {k: r1(v) for k, v in N.items()}, 'edges': [dict(a=a, b=b, via=v, span=s, bends=[r1(q) for q in w]) for a, b, v, s, w in edges] + [dict(a=a, b=b, via=v, span=s, bends=[r1(q) for q in w], spare=True) for a, b, v, s, w in E_SPARE],
 'connectors': {k: dict(line=v['line'], hold=v['hold'], links=v['links'], entries=v.get('entries', {}), exits={r: dict(path=[r1(q) for q in p], speed=s) for r, (p, s) in v.get('exits', {}).items()}, cross=v.get('cross'), **({'over': v['over']} if 'over' in v else {}), **({'spare': v['spare']} if 'spare' in v else {}), **({'way': {l: [r1(q) for q in p] for l, p in v['way'].items()}} if 'way' in v else {}), **({'out': [round(q / math.hypot(*v['out']), 4) for q in v['out']]} if 'out' in v else {})) for k, v in K.items()},
 'stands': {r: dict(stop=r1(s['stop']), heading=round(s['heading'], 4), span=s['span'], area=s['area'], node=name[r]) for r, s in sorted(stands.items())}}
json.dump(out, open(os.path.join(ROOT, 'network.json'), 'w'), indent=0)
print(len(N), 'nodes', len(edges), 'edges', len(stands), 'stands', {a: sum(r[0] == a for r in stands) for a in 'TABCDEFXS'}, {w: sum(s['span'] == w for s in stands.values()) for w in (24, *SIZES)})
if len(sys.argv) > 1 and sys.argv[1] != '-':
    from PIL import Image, ImageDraw
    k, x0, z0 = .62, -450, -320; im = Image.new('RGB', (int(3650*k), int(1700*k)), '#25302c'); D = ImageDraw.Draw(im); P = lambda q: [((a-x0)*k, (b-z0)*k) for a, b in q]
    for t in term: D.polygon(P(t), fill='#556')
    for l in out['runways']: D.line(P([l['origin'], (l['origin'][0] + l['length'], l['origin'][1])]), fill='#000', width=int(46*k))
    for a, b, v, s, w in edges: D.line(P([N[a], *w, N[b]]), fill='#fff' if s > 60 else '#9ce', width=1)
    for c in K.values():
        for q in c.get('entries', {}).values(): D.line(P([c['hold'], *q]), fill='#0cf', width=2)
        for q, _ in c.get('exits', {}).values(): D.line(P([*q, c['hold']]), fill='#f44', width=2)
        for l in c['links']: D.line(P([c['hold'], *c.get('way', {}).get(l, []), N[l]]), fill='#fa0', width=2)
        if c.get('cross'): D.line(P([c['hold'], K[c['cross']]['hold']]), fill='#f0f', width=1)
    for r, s in stands.items():
        for x, z, w in body(s, s['span'] if s['span'] > 30 else 36.5): D.ellipse([*P([(x-w, z-w)])[0], *P([(x+w, z+w)])[0]], fill='#7af')
        D.line(P([s['stop'], N[name[r]]]), fill='#0f8', width=1)
    im.save(sys.argv[1])
