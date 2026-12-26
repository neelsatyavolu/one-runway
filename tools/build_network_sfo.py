"""Authors data/ksfo/network.json: San Francisco's taxiways, runway connectors and stands, along 10L/28R (see osm_frame.py).
Centrelines, hold lines and stands come from OpenStreetMap, runway ends from the FAA's NASR data; what joins what is written by hand.
The curves were checked against the painted lines surveyed for Flightline.
Usage: build_network_sfo.py [picture.html]"""
import json, math, os, sys
os.environ['AIRPORT'] = 'ksfo'; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_frame import load, Frame, ROOT
L28, X1L, X1R = 228.3, 1894.3, 2122.7   # 28L lies this far south of 28R; the 1s cross both here
N = {
 'B437': (437, 640), 'B402': (437, 767), 'B500': (532, 402), 'B579': (579, 350), 'B728': (728, 350), 'B909': (909, 350), 'B1148': (1148, 350), 'B1249': (1249, 350), 'B1530': (1549, 357),
 'B640': (1771, 640), 'B926': (1771, 926), 'B1313': (1771, 1313), 'B1521': (1771, 1521), 'B1597': (1771, 1597), 'B1773': (1772, 1774), 'B1672': (1672, 419), 'B1700': (1728, 484),
 'A520': (520, 767), 'A521': (520, 640), 'A646': (646, 423), 'A728': (728, 423), 'A909': (909, 423), 'A1023': (1023, 423), 'A1077': (1078, 423), 'A1148': (1148, 423), 'A1249': (1249, 423), 'A1321': (1322, 423), 'A1363': (1364, 423), 'A1484': (1484, 423), 'A1560': (1582, 447),
 'A640': (1698, 640), 'A753': (1698, 753), 'A796': (1698, 796), 'A926': (1698, 926), 'A1077s': (1698, 1037), 'A1220': (1698, 1241), 'A1313': (1698, 1313), 'A1521': (1686, 1515), 'A1597': (1681, 1588), 'A1640': (1703, 1638),
 'W5': (437, 841), 'G932': (369, 932), 'G1132': (452, 1132), 'G720': (712, 1132), 'L8': (843, 767), 'L841': (520, 841), 'L9': (864, 841),
 'E5A': (1558, 753), 'E5B': (1492, 796), 'E4': (1540, 1037), 'Y1037': (1633, 1037), 'Y1220': (1633, 1155), 'Y1400': (1633, 1370), 'Y1630': (1613, 1629),
 'E6A': (1321, 612), 'E6B': (1364, 640), 'E7A': (1023, 575), 'E7B': (1077, 599),
 'M3n': (1351, 1262), 'M3s': (1351, 1625), 'M5n': (1291, 1262), 'M5s': (1292, 1594), 'M1322': (1323, 1624), 'M1655': (1655, 1629), 'M1217': (1217, 1686), 'M1350': (1360, 1714), 'M1680': (1680, 1714), 'M2w': (981, 1388), 'M2s': (1030, 1645),
 'x8': (888, 767), 'x5A': (1512, 753), 'x4': (1496, 1037), 'x6A': (1321, 655), 'x6B': (1324, 667), 'x5B': (1468, 845), 'x7A': (1023, 610), 'x7B': (1077, 655), 'x3': (1351, 1218), 'x5': (1291, 1218), 'xG': (765, 1132), 'x2': (981, 1330),
 'A1w': (1999, 1760), 'mT': (1318, 117), 'mD': (1148, 118), 'mK': (909, 118), 'mQ': (668, 117), 'mE': (1639, 118), 'mF': (2007, 383), 'La': (1950, 1833), 'L1600': (2273, 1600), 'L381': (2272, 381), 'P381': (2600, 381), 'F2': (3437, 426), 'F28': (3597, 366),
 # where the ways that crews are not sent by themselves leave the others
 'A1150': (1698, 1150), 'A1280': (1698, 1279), 'A1360': (1698, 1360), 'A1545': (1680, 1545), 'Y1110': (1633, 1112), 'Y1240': (1633, 1239), 'Y1270': (1633, 1270), 'Y1452': (1626, 1452), 'M1395': (1395, 1714), 'B1690': (1771, 1690), 'A579': (574, 484), 'G872': (430, 872), 'L820': (2273, 800), 'L1680': (2273, 1673), 'mG': (2007, 926), 'A2e': (1999, 1646),
 # north of 28R: C, the lane by the great hangar to the freight ramp, and the one into the business ramp
 'C780': (780, -152), 'C909': (909, -152), 'C1148': (1148, -152), 'C1736': (1736, -152), 'C1561': (1561, -152), 'nX1': (1562, -470), 'nX2': (1562, -545), 'X620': (1563, -625),
 'nS1': (788, -250), 'nS2': (787, -285), 'nS3': (788, -320), 'S363': (788, -363),
}
# M1 behind 1L is not joined to A, and B ends there: planes for 1L queue down B, those for 1R go round by A and M2
E = [
 ('W5','B402','B',80,[]), ('B402','B437','B',80,[]), ('B437','B500','B',80,[(437,538),(453,486),(482,451)]), ('B500','B579','B',80,[(568,366)]), ('B579','B728','B',80,[]), ('B728','B909','B',80,[]), ('B909','B1148','B',80,[]), ('B1148','B1249','B',80,[]), ('B1249','B1530','B',80,[]),
 ('B1530','B1672','B',80,[(1596,373),(1640,397)]), ('B1672','B1700','B',80,[(1702,449)]), ('B1700','B640','B',80,[(1737,503),(1753,542),(1766,590)]), ('B640','B926','B',80,[]), ('B926','B1313','B',80,[]), ('B1313','B1521','B',80,[]), ('B1521','B1597','B',80,[]),
 ('A520','A521','A',66,[]), ('A521','A579','A',66,[(519,545)]), ('A579','A646','A',66,[(608,446)]), ('A646','A728','A',66,[]), ('A728','A909','A',66,[]), ('A909','A1023','A',66,[]), ('A1023','A1077','A',66,[]), ('A1077','A1148','A',66,[]), ('A1148','A1249','A',66,[]), ('A1249','A1321','A',66,[]), ('A1321','A1363','A',66,[]), ('A1363','A1484','A',66,[]),
 ('A1484','A1560','A',66,[(1525,426),(1555,436)]), ('A1560','A640','A',66,[(1600,457),(1622,472),(1650,502),(1672,537),(1687,575),(1696,612)]), ('A640','A753','A',66,[]), ('A753','A796','A',66,[]), ('A796','A926','A',66,[]), ('A926','A1077s','A',66,[]), ('A1077s','A1150','A',66,[]), ('A1150','A1220','A',66,[]), ('A1220','A1280','A',66,[]), ('A1280','A1313','A',66,[]), ('A1313','A1360','A',80,[]), ('A1360','A1521','A',80,[(1698,1398),(1691,1462)]), ('A1521','A1545','A',80,[]), ('A1545','A1597','A',80,[(1679,1568)]), ('A1597','A1640','A',80,[]), ('A1640','B1773','A',66,[(1741,1707),(1762,1750)]),
 ('B402','A520','B4',66,[]), ('B437','A521','B3',66,[]), ('B500','A646','B1',66,[(551,409),(589,421)]), ('B728','A728','Q1',66,[]), ('B909','A909','K',66,[]), ('B1148','A1148','D',66,[]), ('B1249','A1249','T',66,[]), ('B1530','A1560','J',66,[(1552,392),(1560,418),(1569,435)]),
 ('B926','A926','G',66,[]), ('B1313','A1313','H',80,[]), ('B1521','A1521','M',80,[(1728,1512)]), 
 ('A520','L8','8',38,[]), ('A520','L841','A',66,[]), ('L841','L9','9',66,[]), ('L841','W5','B5',66,[]), ('W5','G872','G',80,[]), ('G872','G932','G',80,[(386,918)]), ('G932','G1132','G',66,[(352,958),(344,992),(349,1028),(364,1056),(397,1088),(437,1126)]), ('G1132','G720','G',66,[]),
 ('A753','E5A','5A',38,[]), ('A796','E5B','5B',38,[]), ('A1077s','Y1037','4',38,[]), ('Y1037','E4','4',38,[]), ('Y1037','Y1110','Y',42,[]), ('Y1110','Y1220','Y',42,[]), ('Y1220','Y1240','Y',42,[]), ('Y1240','Y1270','Y',42,[]), ('Y1270','Y1400','Y',42,[]), ('Y1400','Y1452','Y',42,[(1632,1407)]), ('Y1452','Y1630','Y',42,[(1619,1507),(1614,1557)]), ('Y1220','A1220','Y',42,[(1649,1181),(1690,1222)]), ('Y1400','A1521','Y',42,[(1640,1383),(1685,1443),(1690,1472)]),
 ('A1321','E6A','6A',38,[]), ('A1363','E6B','6B',38,[]), ('A1023','E7A','7A',38,[]), ('A1077','E7B','7B',38,[]),
 ('L8','x8','8',38,[]), ('E5A','x5A','5A',38,[]), ('E5B','x5B','5B',38,[(1480,814)]), ('E4','x4','4',38,[]), ('E6A','x6A','6A',38,[]), ('E6B','x6B','6B',38,[]), ('E7A','x7A','7A',38,[]), ('E7B','x7B','7B',38,[]), ('M3n','x3','M3',66,[]), ('M5n','x5','M5',80,[]), ('G720','xG','G',66,[]), ('M2w','x2','M2',66,[]),
 ('M3n','M3s','M3',66,[]), ('M5n','M5s','M5',80,[]), ('M3s','M1322','M1',80,[]), ('M1322','M5s','M5',80,[(1305,1616)]), ('M1322','M1217','M1',80,[(1306,1631),(1291,1648),(1275,1667),(1257,1680),(1238,1687)]), ('M3s','Y1630','M1',80,[(1385,1631)]), ('Y1630','M1655','M1',80,[]), ('M1655','A1597','M1',80,[(1672,1616)]), ('M1655','A1640','M1',66,[(1685,1632)]),
 ('M2w','M2s','M2',66,[(981,1571),(987,1604),(1005,1630)]), ('M2s','M1217','M2',66,[]), ('M1217','M1350','M2',66,[]), ('M1350','M1395','M2',66,[]), ('M1395','M1680','M2',66,[]), ('M1680','A1640','M2',66,[(1698,1705),(1712,1682),(1713,1660)]),
 ('B1773','La','A1',80,[(1800,1800)]), ('La','A1w','A1',80,[(1972,1829),(1988,1812),(1998,1785)]),
 # round the south end of the 1s and up the bay side to F, over no runway at all
 ('La','L1680','L',80,[(2028,1851),(2116,1855),(2144,1845),(2240,1772),(2264,1751),(2273,1722)]), ('L1680','L1600','L',80,[]), ('L1600','L820','L',80,[]), ('L820','L381','L',80,[]),
 ('C780','C909','C',80,[]), ('C909','C1148','C',80,[]), ('C1148','C1561','C',80,[]), ('C1561','C1736','C',80,[]), ('C1561','nX1','C',66,[(1562,-222)]), ('nX1','nX2','C',66,[]), ('nX2','X620','C',66,[]),
 ('C780','nS1','C',24,[(781,-205),(787,-234)]), ('nS1','nS2','C',24,[]), ('nS2','nS3','C',24,[]), ('nS3','S363','C',24,[]),
 ('L381','P381','F',80,[]), ('P381','F2','F',80,[(2620,385),(2735,418),(2780,426)]), ('F2','F28','F',80,[(3520,426),(3548,418),(3578,393)]),
]
# real taxiways that a crew is not sent along by itself: they are the controller's to use
E_SPARE = [
 # A pier and B pier straight down to M2 by the road, M2 on to A and B, and M1 straight to the runway
 ('M5s','M1350','M5',80,[(1292,1662),(1298,1685),(1322,1706)]), ('M3s','M1395','M3',66,[(1352,1672),(1357,1691),(1372,1707)]),
 ('M1680','B1773','M2',66,[(1716,1714),(1738,1725),(1754,1744)]), ('M1680','B1690','M2',66,[(1742,1713),(1762,1706)]), ('B1597','B1690','B',80,[]), ('B1690','B1773','B',80,[(1771,1754)]),
 ('M1655','B1597','M1',80,[(1684,1610),(1702,1600),(1725,1597)]), ('A1597','B1597','M1',80,[(1690,1596),(1715,1597)]),
 # between Y, behind the B gates, and A
 ('Y1110','A1077s','Y',42,[(1641,1092),(1686,1054)]), ('Y1240','A1150','Y',42,[(1640,1220),(1688,1173)]), ('Y1270','A1360','Y',42,[(1640,1291),(1688,1338)]), ('Y1400','A1280','Y',42,[(1640,1349),(1688,1302)]), ('Y1452','A1360','Y',42,[(1637,1434),(1664,1413),(1690,1390)]), ('Y1452','A1545','Y',42,[(1629,1470),(1670,1526)]),
 ('B579','A579','Q',66,[]), ('A520','G872','G',66,[(515,787)]), ('A1484','B1672','F',66,[(1562,423),(1643,423)]), ('A1484','B1530','E',66,[(1505,417),(1522,406),(1539,385)]),
]
def turn(x, s, z, back, reach=74):   # a right-angled way off: s is +1 to the south
    return [(x + back, z), (x + back * .45, z + 7 * s), (x + back * .12, z + 26 * s), (x, z + 50 * s)]
R, Lr = '10L/28R', '10R/28L'; ONE_L, ONE_R = '01L/19R', '01R/19L'
K = {  # exits off 28R go south and wait for 28L; .n and .s are the two sides of 28L
 'E': dict(line=R, hold=(1652, 83), out=(-26, 73), links=['mE'], cross='E.w', exits={'28R': ([(1744, 0), (1704, 6), (1682, 20), (1668, 44)], 12)}),
 'T': dict(line=R, hold=(1376, 84), out=(-64, 37), links=['mT'], exits={'28R': ([(1683, 0), (1594, 4), (1510, 21), (1449, 43)], 24)}),
 'D': dict(line=R, hold=(1148, 82), links=['mD'], cross='D.w', exits={'28R': (turn(1148, 1, 0, 76), 9)}),
 'K': dict(line=R, hold=(909, 82), links=['mK'], cross='K.w', exits={'28R': (turn(909, 1, 0, 76), 9)}),
 'Q': dict(line=R, hold=(717, 90), out=(-41, 22), links=['mQ'], exits={'28R': ([(950, 0), (898, 11), (844, 24), (776, 56)], 22)}),
 'E.w': dict(line=R, hold=(1715, -84), out=(26, -73), links=['C1736'], way={'C1736': [(1726, -114)]}, cross='E', exits={'28R': ([(1740, 0), (1710, -7), (1698, -22), (1699, -42)], 8)}),
 'D.w': dict(line=R, hold=(1148, -84), links=['C1148'], cross='D', exits={'28R': (turn(1148, -1, 0, 76), 9)}),
 'K.w': dict(line=R, hold=(909, -84), links=['C909'], cross='K', exits={'28R': (turn(909, -1, 0, 76), 9)}),
 'E.n': dict(line=Lr, hold=(1626, 152), out=(26, -73), links=['mE'], cross='E.s'), 'T.n': dict(line=Lr, hold=(1264, 151), out=(65, -76), links=['mT'], cross='T.s', over=[(1253, 171), (1249, 198)]), 'D.n': dict(line=Lr, hold=(1148, 153), links=['mD'], cross='D.s'), 'K.n': dict(line=Lr, hold=(909, 153), links=['mK'], cross='K.s'), 'Q.n': dict(line=Lr, hold=(624, 142), out=(41, -22), links=['mQ'], cross='Q.s', over=[(607, 156), (590, 181), (580, 209)]),
 'E.s': dict(line=Lr, hold=(1569, 303), out=(-26, 73), links=['B1530'], cross='E.n', exits={'28L': ([(1693, L28), (1640, 235), (1602, 252), (1580, 277)], 19)}),
 'T.s': dict(line=Lr, hold=(1249, 303), links=['B1249'], cross='T.n', exits={'28L': (turn(1249, 1, L28, 76), 9)}),
 'D.s': dict(line=Lr, hold=(1148, 303), links=['B1148'], cross='D.n', exits={'28L': (turn(1148, 1, L28, 76), 9)}),
 'K.s': dict(line=Lr, hold=(909, 303), links=['B909'], cross='K.n', exits={'28L': (turn(909, 1, L28, 76), 9)}),
 'Q.s': dict(line=Lr, hold=(579, 303), links=['B579'], cross='Q.n', exits={'28L': (turn(579, 1, L28, 76), 9)}),
 'F': dict(line=Lr, hold=(3597, 303), links=['F28'], entries={'28L': [(3597, L28 + 40), (3585, L28 + 10), (3556, L28)]}),
 'M1': dict(line=ONE_L, hold=(1817, 1597), links=['B1597'], cross='A2', over=[(1893, 1597), (1938, 1597)], spare=['A2'], entries={'01L': [(1858, 1597), (1885, 1588), (X1L, 1560)]}),
 'M': dict(line=ONE_L, hold=(1817, 1521), links=['B1521'], entries={'01L': [(1858, 1520), (1885, 1508), (X1L, 1480)]}),
 'H': dict(line=ONE_L, hold=(1817, 1313), links=['B1313'], entries={'01L': [(1858, 1312), (1885, 1300), (X1L, 1272)]}),
 'A2': dict(line=ONE_L, hold=(1985, 1606), out=(3, 3), links=['A2e'], cross='M1', spare=['A2e', 'M1']),
 'L2': dict(line=ONE_R, hold=(2206, 1673), links=['L1680'], entries={'01R': [(2159, 1672), (2132, 1662), (X1R, 1634)]}, spare=['L1680']),
 'A1': dict(line=ONE_R, hold=(2045, 1672), links=['A1w', 'A2e'], spare=['A2e'], way={'A2e': [(2023, 1672), (2006, 1664)], 'A1w': [(2028, 1674), (2008, 1688), (2000, 1708)]}, entries={'01R': [(2086, 1672), (2113, 1662), (X1R, 1634)]}),
 # the way to 28L goes over both of the 1s
 'F.w': dict(line=ONE_L, hold=(1817, 404), links=['B1672', 'B1700'], way={'B1672': [(1777, 409), (1722, 415)], 'B1700': [(1774, 410), (1746, 433), (1734, 461)]}, cross='F.m'), 'F.m': dict(line=ONE_L, hold=(1969, 386), links=['mF'], cross='F.w'),
 'F.o': dict(line=ONE_R, hold=(2045, 381), links=['mF'], cross='F.e'), 'F.e': dict(line=ONE_R, hold=(2205, 381), links=['L381'], cross='F.o'),
 # and by G, halfway along them
 'G.w': dict(line=ONE_L, hold=(1817, 926), links=['B926'], cross='G.m', spare=['B926', 'G.m']), 'G.m': dict(line=ONE_L, hold=(1967, 926), links=['mG'], cross='G.w', spare=['mG', 'G.w']),
 'G.o': dict(line=ONE_R, hold=(2045, 926), links=['mG'], cross='G.e', spare=['mG', 'G.e']), 'G.e': dict(line=ONE_R, hold=(2207, 899), out=(5, -3), links=['L820'], way={'L820': [(2240, 868), (2262, 828)]}, cross='G.o', over=[(2171, 918), (2130, 926)], spare=['L820', 'G.o']),
}
# ---- stands: where the lead-in line stops, and the lane it comes off
els = load('airfield'); F = Frame(els); tag = lambda e, k: e.get('tags', {}).get(k)
geo = lambda e: [tuple(F(p['lat'], p['lon'])) for p in e.get('geometry', []) if p]
term = [g for g in (geo(e) for e in els if tag(e, 'aeroway') == 'terminal' or tag(e, 'building') in ('terminal', 'transportation') or 'Terminal' in (tag(e, 'name') or '')) if len(g) > 3]
def seg_dist(p, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]; L = dx*dx + dz*dz; t = 0 if L == 0 else max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dz) / L)); q = (a[0]+t*dx, a[1]+t*dz); return math.dist(p, q), q, t
near_term = lambda p: min(seg_dist(p, r[i-1], r[i])[0] for r in term for i in range(1, len(r)))
LANES = {'A': ('M5', 'M2', 'M1'), 'B': ('M3', 'M1', 'Y', '4'), 'C': ('5B', '4', 'A'), 'D': ('5A', '6B', 'A'), 'E': ('6A', '7B', 'A'), 'F': ('7A', '8', 'A'), 'G': ('9', 'G')}
WIDE = {'A': 66, 'G': 66}
SUPER = {'A6': 80, 'A11': 80}   # where the A380s park
JOINS = {'D1': ('5B', 'E5B'), 'D16': ('6B', 'E6B')}   # in the corners, where the lead-in line ends at the head of the lane
def edge_pts(e): return [N[e[0]], *e[4], N[e[1]]]
MARKS = json.load(open(os.path.join(ROOT, 'marks.json')))   # surveyed from newer pictures than the map: tools/flightline/stands.py
cands = {}
for e in els:
    if tag(e, 'aeroway') != 'parking_position' or not tag(e, 'ref'): continue
    ref, g = tag(e, 'ref'), geo(e)
    if ref[0] not in LANES or not ref[1:].isdigit() or len(g) < 2: continue
    if near_term(g[0]) < near_term(g[-1]): g = g[::-1]
    stop = g[-1]; back = next((p for p in reversed(g[:-1]) if math.dist(p, stop) > 14), g[0]); h = math.atan2(stop[1]-back[1], stop[0]-back[0])
    length = sum(math.dist(g[i-1], g[i]) for i in range(1, len(g)))
    if near_term(stop) > 60: continue
    for x, z, a in sorted(MARKS.get(ref, []), key=lambda m: math.dist(m[:2], stop))[:1]:
        if math.dist((x, z), stop) < 14: stop, h = (x, z), a
    cands.setdefault(ref, []).append((length, stop, h))
lead, stands = {}, {}
for ref, list_ in cands.items():
    best = None
    for length, stop, h in list_:
        dx, dz = -math.cos(h), -math.sin(h)
        for ei, e in enumerate(E):
            if e[2] not in LANES[ref[0]] or e[1][0] == 'x': continue   # stubs are only for tails
            pts = edge_pts(e)
            for i in range(1, len(pts)):
                a, b = pts[i-1], pts[i]; ex, ez = b[0]-a[0], b[1]-a[1]; det = dx*ez - dz*ex; found = []
                if abs(det) > 1e-6:
                    t = ((a[0]-stop[0])*ez - (a[1]-stop[1])*ex) / det; u = ((a[0]-stop[0])*dz - (a[1]-stop[1])*dx) / det
                    if 45 < t < 190 and 0 <= u <= 1: found.append((t, (a[0]+u*ex, a[1]+u*ez)))
                out = (stop[0] + dx*48, stop[1] + dz*48); d, q, _ = seg_dist(out, a, b)
                ang = abs((math.atan2(q[1]-out[1], q[0]-out[0]) - math.atan2(dz, dx) + math.pi) % (2*math.pi) - math.pi)
                if d < 4 or ang < math.radians(62): found.append((48 + d*1.25, q))
                for t, q in found:
                    if best is None or t < best[0]: best = (t, q, ei, i, stop, h)
    if ref in JOINS: v, n = JOINS[ref]; best = (0, N[n], next(i for i, e in enumerate(E) if e[2] == v and e[1] == n), 1, *list_[0][1:])
    if best is None: print('no lane for', ref, [tuple(map(round, c[1])) for c in list_]); continue
    lead[ref] = best[:4]; stands[ref] = dict(stop=best[4], heading=best[5], span=SUPER.get(ref, WIDE.get(ref[0], 36.5)), area=ref[0])
# how wide a plane fits: keep clear of the neighbours' wings, giving up the stands that leave no room at all
def body(s, span):
    x, z = s['stop']; h = s['heading']; c, n = math.cos(h), math.sin(h); L = {36.5: 40, 38: 46, 42: 48, 52: 58, 60.5: 64, 61: 64, 66: 70, 80: 70}[span]
    fus = [(x - c*u, z - n*u, 2.6) for u in range(-4, L, 5)]; w = L * .46
    return fus + [(x - c*(w + abs(k)*L*.16) - n*k*span/2, z - n*(w + abs(k)*L*.16) + c*k*span/2, 1.5) for k in (-1, -.8, -.6, -.4, .4, .6, .8, 1)]
def hit(a, sa, b, sb, room=2): return any(math.dist(p[:2], q[:2]) < p[2] + q[2] + room for p in body(a, sa) for q in body(b, sb))
DROP = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else set()
LIMIT = json.load(open(os.path.join(ROOT, 'limits.json'))) if os.path.exists(os.path.join(ROOT, 'limits.json')) else {}   # the widest plane that can push back; 0 closes the gate
DROP |= {'A12', 'E12', 'F7'} | {r for r, w in LIMIT.items() if not w}   # overlaps its neighbours at the pier's end
shut = {r: stands[r] for r, w in LIMIT.items() if not w and r in stands}
kept = []
for ref in sorted(stands, key=lambda r: (r not in SUPER, r[0] not in WIDE, r[0], int(r[1:]))):
    if ref in DROP: continue
    s = stands[ref]; least = 52 if ref[0] in WIDE else 36.5
    ok = next((w for w in (80, 66, 61, 52, 42, 38, 36.5) if w <= s['span'] and w >= min(least, 36.5) and not any(hit(s, w, stands[k], stands[k]['span']) for k in kept)), None)
    if ok is None: print('no room at', ref); continue
    s['span'] = ok; kept.append(ref)
# room for a bigger plane where the neighbours leave it and the lane is wide enough
for ref in kept:
    s = stands[ref]
    for w in (61, 52, 42):
        if ref[0] in WIDE or w <= s['span'] or E[lead[ref][2]][3] < w: continue
        if not any(hit(s, w, stands[k], stands[k]['span']) for k in kept if k != ref): s['span'] = w; break
for ref in kept: stands[ref]['span'] = min(stands[ref]['span'], LIMIT.get(ref, 99))
stands = {r: stands[r] for r in kept}; lead = {r: lead[r] for r in kept}
by_edge = {}
for ref, (_, q, ei, i) in lead.items(): by_edge.setdefault(ei, []).append((i, q, ref))
edges, name_of = [], {}
for ei, e in enumerate(E):
    if ei not in by_edge: edges.append(e); continue
    pts = edge_pts(e); order = sorted(by_edge[ei], key=lambda c: (c[0], math.dist(pts[c[0]-1], c[1]))); cur, bends, last = e[0], [], 0
    for i, q, ref in order:
        bends += pts[last+1:i]; last = max(last, i - 1); ends = [k for k in (cur, e[1]) if math.dist(N[k], q) < 14]
        if ends: name_of[ref] = ends[0]; continue
        name = 'n' + ref; N[name] = q; edges.append((cur, name, e[2], e[3], list(bends))); bends = []; name_of[ref] = name; cur = name
    bends += pts[last+1:-1]; edges.append((cur, e[1], e[2], e[3], bends))
# freight noses in from the lane by the hangar, business jets from the lane off C
for ref, stop, h, span, area in (('X1', (1655, -470), 0, 52, 'cargo'), ('X2', (1655, -545), 0, 52, 'cargo'), ('S1', (838, -250), 0, 24, 'ga'), ('S2', (838, -285), 0, 24, 'ga'), ('S3', (838, -320), 0, 24, 'ga')):
    stands[ref] = dict(stop=stop, heading=h, span=span, area=area); name_of[ref] = 'n' + ref
r1 = lambda p: [round(v, 1) for v in p]; FT = .3048
out = {'source': 'FAA NASR 26 Nov 2026 (public domain); (c) OpenStreetMap contributors, ODbL', 'bearing': round(F.bearing, 2),
 'runways': [
  dict(id=R, low='10L', high='28R', origin=[0, 0], u=[1, 0], length=3613.6, width=61, thresholds={'28R': 3522.2, '10L': 0}, glide={'28R': 3.0, '10L': 3.0}),
  dict(id=Lr, low='10R', high='28L', origin=[149, L28], u=[1, 0], length=3464.6, width=61, thresholds={'28L': 3373.3, '10R': 0}, glide={'28L': 2.85, '10R': 3.0}),
  dict(id=ONE_L, low='01L', high='19R', origin=[X1L, 1613.7], u=[0, -1], length=2329.6, width=61, thresholds={'01L': 640*FT, '19R': 2329.6}, glide={'01L': 3.0, '19R': 3.15}),
  dict(id=ONE_R, low='01R', high='19L', origin=[X1R, 1689.8], u=[0, -1], length=2634, width=61, thresholds={'01R': 560*FT, '19L': 2634}, glide={'01R': 3.0, '19L': 3.0})],
 'flows': (lambda west: {'west': west, 'fog': {**west, 'arrive': ['28R']}})(dict(arrive=['28R', '28L'], depart=['01R', '01L', '28L'], leave={'01L': [-.9, -.6, -.35], '01R': [0, .35, .8], '28L': [-.5, -.2]},
   spots=[dict(at='A1', end='01R'), dict(at='L2', end='01R', spare=True), dict(at='M1', end='01L'), dict(at='M', end='01L'), dict(at='H', end='01L'), dict(at='F', end='28L', crossing=True, big=True)])),
 'tastes': [{}, {'A': .55}, {'B': .6, 'A': 1.8}, {'M2': .5}, {'Y': 3}, {'H': .1, 'B': .7}, {'L': 4}, {'L': 4, 'H': .1, 'B': .7}],
 'closed': [dict(id=r, stop=r1(s['stop']), heading=round(s['heading'], 4)) for r, s in shut.items() if not any(hit(s, 36.5, stands[k], stands[k]['span'], 1) for k in kept)],
 'nodes': {k: r1(v) for k, v in N.items()}, 'edges': [dict(a=a, b=b, via=v, span=s, bends=[r1(q) for q in w]) for a, b, v, s, w in edges] + [dict(a=a, b=b, via=v, span=s, bends=[r1(q) for q in w], spare=True) for a, b, v, s, w in E_SPARE],
 'connectors': {k: dict(line=v['line'], hold=v['hold'], links=v['links'], entries=v.get('entries', {}), exits={r: dict(path=[r1(q) for q in p], speed=s) for r, (p, s) in v.get('exits', {}).items()}, cross=v.get('cross'), **{n: [r1(q) for q in v[n]] for n in ('over',) if n in v}, **({'spare': v['spare']} if 'spare' in v else {}), **({'way': {l: [r1(q) for q in p] for l, p in v['way'].items()}} if 'way' in v else {}), **({'out': [round(c / math.hypot(*v['out']), 4) for c in v['out']]} if 'out' in v else {})) for k, v in K.items()},
 'stands': {r: dict(stop=r1(s['stop']), heading=round(s['heading'], 4), span=s['span'], area=s['area'], node=name_of[r]) for r, s in sorted(stands.items())}}
json.dump(out, open(os.path.join(ROOT, 'network.json'), 'w'), indent=0); print(len(N), 'nodes', len(edges), 'edges', len(stands), 'stands', {a: sum(r[0] == a for r in stands) for a in LANES}, {w: sum(s['span'] == w for s in stands.values()) for w in (36.5, 38, 42, 52, 61, 66)})
if len(sys.argv) > 1 and sys.argv[1] != '-':
    from PIL import Image, ImageDraw
    k, x0, z0 = 1, 350, 200; im = Image.open(sys.argv[1]).convert('RGB'); D = ImageDraw.Draw(im); P = lambda q: [((a-x0)*k, (b-z0)*k) for a, b in q]
    for a, b, v, s, w in edges: D.line(P([N[a], *w, N[b]]), fill='#fff', width=3)
    for c in K.values():
        for q in [*c.get('entries', {}).values()]: D.line(P([c['hold'], *q]), fill='#0cf', width=3)
        for q, _ in c.get('exits', {}).values(): D.line(P([*q, c['hold']]), fill='#f44', width=3)
        for l in c['links']: D.line(P([c['hold'], N[l]]), fill='#fff', width=3)
    for r, s in stands.items():
        for x, z, w in body(s, s['span']): D.ellipse([(x-x0-w), (z-z0-w), (x-x0+w), (z-z0+w)], fill='#024')
        D.line(P([s['stop'], N[name_of[r]]]), fill='#0f8', width=1); D.text(P([s['stop']])[0], f"{r}/{s['span']:g}", fill='#ff0')
    for n, p in N.items(): D.ellipse([p[0]-x0-3, p[1]-z0-3, p[0]-x0+3, p[1]-z0+3], fill='#90f')
    im.save(sys.argv[1].replace('.png', '-net.png'))
