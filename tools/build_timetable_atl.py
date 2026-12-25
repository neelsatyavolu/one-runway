"""Builds data/katl/timetable.json, one day on the north side of Atlanta:  python3 -I tools/build_timetable_atl.py <folder> <month.csv> <airports.csv>

The folder is the one build_timetable.py reads (the FAA registry in f/); month.csv is the DOT's on-time table; airports.csv is OurAirports'.
Atlanta splits its traffic: what goes north, or comes from there, uses the two northern runways, and in the busiest quarters of an hour
what one runway cannot take goes to the other side. The DOT's table has no flights from abroad: OVERSEAS lists the airlines' published
routes to the north with times of day that are about right, not looked up. The DOT does not say who parks where either: see AREAS.
"""
import collections, csv, json, math, sys
from pathlib import Path
D, MONTH, PLACES, DAY = Path(sys.argv[1]), sys.argv[2], sys.argv[3], '2026-09-24'; HERE = Path(__file__).resolve().parent.parent
ref = {r['CODE'].strip(): r['MODEL'].strip() for r in csv.DictReader(open(D / 'f/ACFTREF.txt', encoding='utf-8-sig'))}
model = {'N' + r['N-NUMBER'].strip(): ref.get(r['MFR MDL CODE'].strip(), '') for r in csv.DictReader(open(D / 'f/MASTER.txt', encoding='utf-8-sig'))}
CODE = {'WN': 'SWA', 'AS': 'ASA', 'OO': 'SKW', 'UA': 'UAL', 'DL': 'DAL', 'AA': 'AAL', 'F9': 'FFT', 'B6': 'JBU', 'YX': 'RPA', 'OH': 'JIA', 'MQ': 'ENY'}
NEAR = {'a321': ['a21n'], 'a21n': ['a321'], 'a320': ['a20n', 'a319'], 'a20n': ['a320'], 'b38m': ['b738'], 'b738': ['b739', 'b38m'], 'bcs3': ['a320'], 'crj7': ['crj9'], 'b737': ['b738'], 'e170': ['e75l']}
KINDS = (('737-9GP', 'b739'), ('737-7', 'b737'), ('757-3', 'b753'), ('757', 'b752'), ('717', 'b712'), ('ERJ 170-1', 'e170'), ('ERJ', 'e75l'), ('A330-3', 'a333'), ('A330-9', 'a339'), ('A330', 'a332'), ('A350', 'a359'), ('A319', 'a319'), ('CL-600-2C', 'crj7'), ('CL-600-2D', 'crj9'), ('767-4', 'b764'), ('767', 'b763'))
MOST = {1: (8, 31), 0: (10, 37)}  # what one runway takes in a quarter of an hour and in an hour, landing and leaving
AREAS = {'DAL': 'TABCDEF', 'SWA': 'C', 'FFT': 'D', 'AAL': 'T', 'UAL': 'D', 'JBU': 'D', 'ASA': 'D', 'ACA': 'D'}
index = json.loads((HERE / 'public/liveries/index.json').read_text()); index.setdefault('b712', {'DAL': {}})
def painted(paint, t): return next((q for q in [t, *NEAR.get(t, [])] if paint in index.get(q, {})), None)
def kind(m):
    if m.startswith('737-9'): return 'b39m' if m == '737-9' else 'b739'
    if m.startswith('737-8'): return 'b38m' if m == '737-8' else 'b738'
    if m.startswith('A320'): return 'a20n' if m.endswith('N') else 'a320'
    if m.startswith('A321'): return 'a21n' if m.endswith('N') else 'a321'
    if m.startswith('BD-500'): return 'bcs3' if '1A11' in m else 'bcs1'
    return next((t for start, t in KINDS if m.startswith(start)), None)
at = {r['iata_code']: (math.radians(float(r['latitude_deg'])), math.radians(float(r['longitude_deg']))) for r in csv.DictReader(open(PLACES, encoding='utf8')) if r['iata_code']}
def northward(c):  # 1 due north, 0 east or west
    (a, o), (b, p) = at['ATL'], at[c]; x, y = math.cos(a) * math.sin(b) - math.sin(a) * math.cos(b) * math.cos(p - o), math.sin(p - o) * math.cos(b); return x / math.hypot(x, y)
mins = lambda t: (int(t[:2]) * 60 + int(t[-2:])) % 1440
def regional(code, n):  # whose colours a regional airline wears, by its flight numbers
    return {'SKW': 'UAL' if 5000 <= n < 6000 else 'DAL', 'RPA': 'UAL' if 3400 <= n < 3700 else 'AAL' if 4300 <= n < 4900 else 'DAL', 'JIA': 'AAL', 'ENY': 'AAL'}.get(code, code)
flights, lost, seen, south = [], collections.Counter(), set(), 0
for r in csv.DictReader(open(MONTH, encoding='latin1')):
    if r['FlightDate'] != DAY or 'ATL' not in (r['Origin'], r['Dest']) or r['Cancelled'] not in ('0.00', '0'): continue
    inn = r['Dest'] == 'ATL'; there = r['Origin'] if inn else r['Dest']; up = northward(there)
    if up < -.03: south += 1; continue
    m, code, n = model.get(r['Tail_Number'], ''), CODE.get(r['Reporting_Airline']), int(r['Flight_Number_Reporting_Airline']); t = kind(m) if m else None
    if not t or not code: lost[m or 'no type'] += 1; continue
    paint = regional(code, n); q = painted(paint, t)
    if not q: lost[paint, t] += 1; continue
    f = dict(id=f'{code}{n}', paint=paint, type=q, at=mins(r['CRSArrTime' if inn else 'CRSDepTime'].zfill(4)), arr=inn, city=r['OriginCityName' if inn else 'DestCityName'].split(',')[0].split('/')[0], tail=r['Tail_Number'], up=up)
    if (f['id'], inn) not in seen: seen.add((f['id'], inn)); flights.append(f)
OVERSEAS = """
DAL71 a339 Amsterdam 1335 DAL72 1655 | DAL75 a333 Amsterdam 1720 DAL74 2135 | DAL83 a339 Paris 1405 DAL82 1735 | DAL85 a359 Paris 1755 DAL84 2205 | DAL31 a339 London 1455 DAL30 1810 | DAL33 b764 London 1905 DAL32 2230
DAL15 b764 Frankfurt 1425 DAL14 1640 | DAL67 a339 Rome 1530 DAL66 1735 | DAL109 b764 Madrid 1510 DAL108 1845 | DAL115 b763 Barcelona 1445 DAL114 1720 | DAL177 b763 Dublin 1350 DAL176 2140 | DAL65 b763 Zurich 1505 DAL64 1750 | DAL131 b763 Munich 1520 DAL130 1625
DAL26 a359 Seoul 1750 DAL27 1235 | DAL294 a359 Tokyo 1615 DAL295 1050 | AFR688 a359 Paris 1515 AFR689 1720 | KLM621 b78x Amsterdam 1420 KLM622 1615 | VIR103 a35k London 1550 VIR104 1755 | BAW227 b772 London 1935 BAW226 2125
DLH444 a359 Frankfurt 1435 DLH445 1650 | THY31 b789 Istanbul 1745 THY32 2140 | KAL35 b77w Seoul 1010 KAL36 1230 | QTR755 a35k Doha 1615 QTR756 1850 | ACA1861 bcs3 Toronto 1125 ACA1862 1215 | ACA1865 bcs3 Toronto 1820 ACA1866 1905 | ACA7683 crj9 Montreal 1010 ACA7684 1050"""
for row in OVERSEAS.replace('\n', ' | ').split(' | '):
    if not row.strip(): continue
    a, t, city, came, b, goes = row.split(); q = painted(a[:3], t)
    if not q: lost[a[:3], t] += 1; continue
    for i, when, inn in ((a, came, True), (b, goes, False)):
        if (i, inn) in seen: old = next(f for f in flights if f['id'] == i and f['arr'] == inn); flights.remove(old); print('number in use at home:', i, old['city'])
        seen.add((i, inn)); flights.append(dict(id=i, paint=a[:3], type=q, at=mins(when), arr=inn, city=city, tail=a, up=2))
# in the busiest spells the flights least to the north go to the other side
kept = []
for f in sorted(flights, key=lambda f: (-f['up'], f['at'], f['id'])):
    same = [g['at'] for g in kept if g['arr'] == f['arr']]; quarter, hour = MOST[int(f['arr'])]
    crowd = lambda wide, most: any(sum(s <= q < s + wide for q in same) >= most for s in range(f['at'] - wide + 1, f['at'] + 1))
    if not crowd(15, quarter) and not crowd(60, hour): kept.append(f)
print(len(flights), 'north of the airport,', south, 'south;', len(flights) - len(kept), 'moved over in the busiest spells'); flights = sorted(kept, key=lambda f: (f['at'], f['id'])); out = []
for f in flights:
    then = next((g['id'] for g in flights if f['arr'] and not g['arr'] and g['tail'] == f['tail'] and g['at'] > f['at'] + 20), '')
    out.append([f['id'], f['paint'], f['type'], f['at'], 1 if f['arr'] else 0, f['city'], then])
stands = json.load(open(HERE / 'data/katl/network.json'))['stands']; big = lambda p: p not in AREAS
gates = {p: sorted(s for s in stands if s[0] in AREAS.get(p, 'EF') and s[1:].isdigit()) for p in sorted({f['paint'] for f in flights})}
(HERE / 'data/katl/timetable.json').write_text(json.dumps({'source': f'US DOT on-time table for {DAY} and FAA registry; flights from abroad after published routes, at approximate times', 'gates': gates, 'flights': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(out), 'flights; links', sum(bool(o[6]) for o in out), 'lost', lost.most_common(20))
for inn in (1, 0): print('arrivals' if inn else 'departures', [sum(1 for f in flights if f['arr'] == bool(inn) and f['at'] // 60 == h) for h in range(24)])
mix = collections.Counter((f['paint'], f['type']) for f in flights)
for p in sorted({p for p, _ in mix}, key=lambda p: -sum(n for (q, _), n in mix.items() if q == p)): print(p, {t: n for (q, t), n in sorted(mix.items(), key=lambda m: -m[1]) if q == p})
