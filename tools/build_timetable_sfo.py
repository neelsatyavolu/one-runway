"""Builds data/ksfo/timetable.json, one day at San Francisco.

  python3 -I tools/build_timetable_sfo.py <folder> <board.json>[@11:40] ...

The folder is the one build_timetable.py reads, with sfo.csv (the SFO rows of the DOT's on-time table for the day) in it;
board.json is the airport's own flight board (flysfo.com/flysfo/api/flight-status): international flights, which do not
report to the DOT, and the gates each airline uses. With @ and a time, only what that board has before it: two days then make one,
and no hour is counted twice.
"""
import csv, json, sys, collections, os
from pathlib import Path
D, DAY = Path(sys.argv[1]), '2026-09-24'; LIV = Path(__file__).resolve().parent.parent / 'public/liveries'
ref = {r['CODE'].strip(): r['MODEL'].strip() for r in csv.DictReader(open(D / 'f/ACFTREF.txt', encoding='utf-8-sig'))}
model = {'N' + r['N-NUMBER'].strip(): ref.get(r['MFR MDL CODE'].strip(), '') for r in csv.DictReader(open(D / 'f/MASTER.txt', encoding='utf-8-sig'))}
CODE = {'WN': 'SWA', 'AS': 'ASA', 'OO': 'SKW', 'UA': 'UAL', 'DL': 'DAL', 'AA': 'AAL', 'F9': 'FFT', 'B6': 'JBU', 'HA': 'HAL', 'G4': 'AAY', 'NK': 'NKS'}
index = json.loads((LIV / 'index.json').read_text())
# the nearest type there is in that airline's colours
NEAR = {'a321': ['a21n', 'a320'], 'a21n': ['a321'], 'a320': ['a20n', 'a319'], 'a20n': ['a320'], 'b38m': ['b738'], 'b738': ['b739', 'b38m'], 'e75l': [], 'b764': ['b763'], 'a332': ['a333'], 'e295': ['e290'], 'b77l': ['b77w']}
def painted(paint, t):
    for q in [t, *NEAR.get(t, [])]:
        if paint in index.get(q, {}): return q
def kind(m):
    if m.startswith('737-9'): return 'b39m' if m == '737-9' else 'b739'
    if m.startswith('737-8'): return 'b38m' if m == '737-8' else 'b738'
    for start, t in (('737-7', 'b737'), ('757-3', 'b753'), ('757', 'b752'), ('ERJ', 'e75l'), ('A330-3', 'a333'), ('A330', 'a332'), ('A319', 'a319'), ('CL-600-2B', 'crj2'), ('CL-600-2C', 'crj7'), ('767-4', 'b764'), ('767', 'b763'), ('777-3', 'b77w'), ('777', 'b772'), ('787-10', 'b78x'), ('787-9', 'b789'), ('787', 'b788'), ('BD-500-1A10', 'bcs1'), ('BD-500', 'bcs3')):
        if m.startswith(start): return t
    if m.startswith('A320'): return 'a20n' if m.endswith('N') else 'a320'
    if m.startswith('A321'): return 'a21n' if 'N' in m else 'a321'
mins = lambda t: (int(t[:2]) * 60 + int(t[-2:])) % 1440
# the board only looks about sixteen hours ahead: boards read at different hours of the day make the whole one
number = lambda r: f"{r['airline']['icao_code']}{int(''.join(c for c in r['flight_number'] if c.isdigit()))}"
board, named = [], {}
for f in sys.argv[2:]:
    path, _, until = f.partition('@'); rows = [r for r in json.load(open(path))['data'] if not r.get('is_code_share') and not r.get('original_flight')]
    named.update({r['flight_id']: number(r) for r in rows}); board += [r for r in rows if not until or r['scheduled_aod_time'][11:16] < until]
CALLED = {'San Jose/Los Cabos': 'Los Cabos', 'Sapporo Chitose': 'Sapporo', 'Tahiti-Faaa International Airport': 'Papeete'}
flights, lost, seen = [], collections.Counter(), set()
# who a regional airline flies for, from the board: SkyWest's planes wear the colours of United, Alaska, Delta or American
wears = {}
for r in board:
    if (r.get('callsign') or '').startswith('SKW'): wears[r['callsign'][3:].lstrip('0')] = r['airline']['icao_code']
for r in csv.DictReader(open(D / 'sfo.csv')):
    if r['FlightDate'] != DAY or r['Cancelled'] not in ('0.00', '0'): continue
    inn, m = r['Dest'] == 'SFO', model.get(r['Tail_Number'], ''); t = kind(m) if m else None; code = CODE.get(r['Reporting_Airline']); n = int(r['Flight_Number_Reporting_Airline'])
    if not t or not code: lost[m or 'no type'] += 1; continue
    paint = code
    if code == 'SKW': paint = 'UAL' if t == 'crj2' or 5000 <= n < 6000 else 'ASA' if 3000 <= n < 3600 else 'DAL' if 3600 <= n < 4400 else 'UAL'
    if code == 'HAL': paint = 'ASA' if painted('ASA', t) else 'HAL'
    q = painted(paint, t)
    if not q: lost[(paint, t)] += 1; continue
    f = dict(id=f'{code}{n}', paint=paint, type=q, at=mins(r['CRSArrTime' if inn else 'CRSDepTime'].zfill(4)), arr=inn, city=r['OriginCityName' if inn else 'DestCityName'].split(',')[0].split('/')[0], tail=r['Tail_Number'])
    if (f['id'], inn) not in seen: seen.add((f['id'], inn)); flights.append(f)
us = set(r['Origin'] for r in csv.DictReader(open(D / 'sfo.csv'))) | set(r['Dest'] for r in csv.DictReader(open(D / 'sfo.csv')))
gates = collections.defaultdict(collections.Counter); abroad = 0
for r in board:
    a, g, t = r['airline']['icao_code'], (r.get('gate') or {}).get('gate_number'), ((r.get('aircraft_transport_type') or {}).get('icao_code') or '').lower()
    if g: gates[a][g] += 1
    home = r['airport']['iata_code'] in us or (r['airport'].get('icao_code') or 'K')[0] == 'K'
    if r['flight_nature'] != 'PAX' or home and a not in ('MXY', 'SCX'): continue  # Breeze and Sun Country do not report to the DOT either
    q = painted(a, 'e75l' if t == 'e175' else t); inn = r['flight_kind'] == 'Arrival'
    if not q: lost[(a, t)] += 1; continue
    place = r['airport'].get('airport_city') or r['airport']['airport_name']
    f = dict(id=number(r), paint=a, type=q, at=mins(r['scheduled_aod_time'][11:16]), arr=inn, city=CALLED.get(place, place.replace(' International', '').replace(' Airport', '').split('/')[0]), tail=named.get(r.get('linked_flight_id')) if inn else number(r))
    if (f['id'], inn) not in seen: seen.add((f['id'], inn)); flights.append(f); abroad += 1
    elif (was := next(g for g in flights if g['id'] == f['id'] and g['arr'] == inn))['city'] != f['city']: print('number in use:', f['id'], f['city'], 'by', was['city'])
flights.sort(key=lambda f: (f['at'], f['id'])); out = []
for f in flights:
    then = next((g['id'] for g in flights if f['arr'] and not g['arr'] and g['tail'] == f['tail'] and g['at'] > f['at'] + 20), '')
    out.append([f['id'], f['paint'], f['type'], f['at'], 1 if f['arr'] else 0, f['city'], then])
stands = json.load(open(Path(__file__).resolve().parent.parent / 'data/ksfo/network.json'))['stands']
Path(__file__).resolve().parent.parent.joinpath('data/ksfo/timetable.json').write_text(json.dumps({'source': f'US DOT on-time table for {DAY}, FAA registry, and the flysfo.com flight board of 2026-12-23 and 24', 'gates': {k: sorted(g for g, n in v.items() if g in stands) for k, v in sorted(gates.items()) if any(f['paint'] == k for f in flights)}, 'flights': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(out), 'flights', abroad, 'abroad; links', sum(bool(o[6]) for o in out), 'lost', lost.most_common(20)); mix = collections.Counter((f['paint'], f['type']) for f in flights)
for p in sorted({p for p, _ in mix}, key=lambda p: -sum(n for (q, _), n in mix.items() if q == p)): print(p, {t: n for (q, t), n in mix.items() if q == p}, sorted({g[0] for g in gates[p] if g in stands}))
