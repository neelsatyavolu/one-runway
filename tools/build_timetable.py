"""Builds data/ksan/timetable.json, one real day at San Diego.

  python3 tools/build_timetable.py <folder>

The folder holds: san.csv, the SAN rows of the US DOT's on-time table (transtats.bts.gov, "Reporting Carrier On-Time
Performance"); f/MASTER.txt and f/ACFTREF.txt from the FAA's ReleasableAircraft.zip, which turn tail numbers into types;
and arrivals-1.json and departures-1.json, the airport's own flight board (san.org/arrivals), for airlines that do not
report to the DOT and for the gates each airline uses.
"""
import csv, json, sys, collections
from pathlib import Path
D, DAY = Path(sys.argv[1]), '2026-09-24'
ref = {r['CODE'].strip(): r['MODEL'].strip() for r in csv.DictReader(open(D / 'f/ACFTREF.txt', encoding='utf-8-sig'))}
model = {'N' + r['N-NUMBER'].strip(): ref.get(r['MFR MDL CODE'].strip(), '') for r in csv.DictReader(open(D / 'f/MASTER.txt', encoding='utf-8-sig'))}
CODE = {'WN': 'SWA', 'AS': 'ASA', 'OO': 'SKW', 'UA': 'UAL', 'DL': 'DAL', 'AA': 'AAL', 'F9': 'FFT', 'B6': 'JBU', 'JL': 'JAL', 'AC': 'ACA', 'MX': 'MXY', 'WS': 'WJA', 'LH': 'DLH', 'BA': 'BAW', 'HA': 'HAL', 'SY': 'SCX', 'CM': 'CMP'}
OTHERS = {'JL': 'b788', 'AC': 'b38m', 'MX': 'bcs3', 'WS': 'b38m', 'LH': 'a359', 'BA': 'b772', 'HA': 'a332', 'SY': 'b738', 'CM': 'b39m'}
# American airlines' flights abroad are not in the DOT's table, and the board does not say with what: these are their usual planes there
ABROAD, USUAL = {'SJD', 'PVR', 'LTO'}, {'AS': 'b738', 'WN': 'b738'}
# the nearest type the game has in that airline's colours
SWAP = {('ASA', 'a21n'): 'b39m', ('DAL', 'b738'): 'b739', ('UAL', 'b38m'): 'b39m', ('AAL', 'b738'): 'b738', ('FFT', 'a321'): 'a21n'}
def kind(m):
    for start, t in (('737-7', 'b737'), ('737-9', None), ('737-8', None), ('757', 'b752'), ('ERJ', 'e75l'), ('A330', 'a332'), ('A319', 'a319')):
        if m.startswith(start):
            if t: return t
            if m in ('737-8', '737-9'): return {'737-8': 'b38m', '737-9': 'b39m'}[m]
            return 'b739' if m.startswith('737-9') else 'b738'
    if m.startswith('A320'): return 'a20n' if m.endswith('N') else 'a320'
    if m.startswith('A321'): return 'a21n' if 'N' in m else 'a321'
    raise ValueError(m)
mins = lambda t: int(t[:2]) * 60 + int(t[-2:])
flights = []
for r in csv.DictReader(open(D / 'san.csv')):
    if r['FlightDate'] != DAY or r['Cancelled'] not in ('0.00', '0'): continue
    inn, m = r['Dest'] == 'SAN', model.get(r['Tail_Number'], '')
    if not m: continue
    code = CODE[r['Reporting_Airline']]; paint = 'ASA' if code == 'SKW' else code; t = kind(m)
    if t == 'a332': code = paint = 'HAL'
    t = SWAP.get((paint, t), t)
    flights.append(dict(id=f"{code}{int(r['Flight_Number_Reporting_Airline'])}", paint=paint, type=t, at=mins(r['CRSArrTime' if inn else 'CRSDepTime'].zfill(4)), arr=inn, city=r['OriginCityName' if inn else 'DestCityName'].split(',')[0].split('/')[0], tail=r['Tail_Number']))
gates = collections.defaultdict(collections.Counter)
for name in ('arrivals', 'departures'):
    for r in json.load(open(D / f'{name}-1.json')):
        code = CODE.get(r['AIRLINE_CODE'])
        if not code: continue
        if r['GATE']: gates[code][r['GATE']] += 1
        if r['AIRPORT_CODE'] in ABROAD and r['AIRLINE_CODE'] in USUAL:
            n, regional = int(r['FLIGHT_NUMBER']), r['AIRLINE_CODE'] == 'AS' and 3000 <= int(r['FLIGHT_NUMBER']) < 3600  # those fly as SkyWest
            flights.append(dict(id=f"{'SKW' if regional else code}{n}", paint=code, type='e75l' if regional else USUAL[r['AIRLINE_CODE']], at=mins(r['SCHEDULED_TIME']), arr=name == 'arrivals', city=r['AIRPORT_CITY'], tail=f"{code}{n}"))
        if r['AIRLINE_CODE'] in OTHERS and not any(f['id'] == f"{code}{r['FLIGHT_NUMBER']}" and f['arr'] == (name == 'arrivals') for f in flights): flights.append(dict(id=f"{code}{r['FLIGHT_NUMBER']}", paint=code, type=OTHERS[r['AIRLINE_CODE']], at=mins(r['SCHEDULED_TIME']), arr=name == 'arrivals', city=r['AIRPORT_CITY'], tail=code))
flights.sort(key=lambda f: (f['at'], f['id']))
out = []
for f in flights:
    then = next((g['id'] for g in flights if f['arr'] and not g['arr'] and g['tail'] == f['tail'] and g['at'] > f['at'] + 20), '')
    out.append([f['id'], f['paint'], f['type'], f['at'], 1 if f['arr'] else 0, f['city'], then])
Path('data/ksan/timetable.json').write_text(json.dumps({'source': f'US DOT on-time table for {DAY}, FAA registry, and the san.org flight board of 2026-12-23', 'gates': {k: sorted(g for g, n in v.items() if n > 1) for k, v in sorted(gates.items())}, 'flights': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(out), collections.Counter((f['paint'], f['type']) for f in flights), sum(bool(o[6]) for o in out))
