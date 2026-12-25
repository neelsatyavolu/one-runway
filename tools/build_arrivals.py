"""Authors data/<airport>/arrivals.json: the ways planes really come in, from the FAA's own published procedures.
  AIRPORT=ksfo python3 -I tools/build_arrivals.py <FAACIFP18> <airports.csv>
FAACIFP18: the FAA's Coded Instrument Flight Procedures (public domain), aeronav.faa.gov. airports.csv: OurAirports (public domain)."""
import csv, json, math, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from osm_frame import AIRPORT, Frame, ROOT, load
NM = 1852; CODE = AIRPORT.upper(); F = Frame(load('airfield'))

def place(s):
    m = re.search(r'([NS])(\d{2})(\d{2})(\d{4})([EW])(\d{3})(\d{2})(\d{4})', s)
    if not m: return None
    g = m.groups(); la = int(g[1]) + int(g[2]) / 60 + int(g[3]) / 360000; lo = int(g[5]) + int(g[6]) / 60 + int(g[7]) / 360000
    return (la if g[0] == 'N' else -la, lo if g[4] == 'E' else -lo)
FIX, HOME = {}, None
for l in open(sys.argv[1], encoding='latin1'):
    if l[4:6] == 'EA' and place(l[32:51]): FIX.setdefault(l[13:18].strip(), place(l[32:51]))
    if l[4:10] == 'P ' + CODE and l[12] == 'C' and place(l[32:51]): FIX[l[13:18].strip()] = place(l[32:51])
    if l[4:10] == 'P ' + CODE and l[12] == 'A': HOME = place(l[32:51])
CYCLE = open(sys.argv[1], encoding='latin1').readline()[35:39]

# Each way in: the published arrival, where its planes come from, the fixes it passes, and how it meets the final.
#   side: a downwind leg on that side, this many nautical miles across (at San Diego through KLOMN, 4.4), then base; join: straight to the final, this far out (nm)
#   alone: only while one runway is landing, since it would cross the other's final
WAYS = {
  'ksan': {
    '27': [dict(id='COMIX2', of='north', fixes='LNTRN XMANS', side=-1, across=4.35),
           dict(id='PLYYA2', of='ocean', fixes='PLYYA MNLYT XMANS', side=-1, across=4.35),
           dict(id='LUCKI1', of='east', fixes='LUCKI LYNDI', join=12.9, side=-1)],
    '09': [dict(id='COMIX2', of='north', fixes='FLSHH LNTRN', join=8.5, side=1),
           dict(id='PLYYA2', of='ocean', fixes='PLYYA MNLYT', join=9.9, side=1),
           dict(id='TOPGN2', of='east', fixes='ISEMN ZIPPP TMCAT', side=1, across=5.0)]},
  'ksfo': {
    '28R': [dict(id='BDEGA4', of='north', fixes='BDEGA CORKK', side=-1, across=4.2),
            dict(id='DYAMD5', of='east', fixes='FRELY ARCHI', join=10.0, side=-1),
            dict(id='SERFR4', of='south', fixes='FOLET EDDYY', join=10.0, side=-1, alone=True),
            dict(id='PIRAT3', of='ocean', fixes='BRINY ARGGG', join=10.5, side=-1, alone=True)],
    '28L': [dict(id='BDEGA4', of='north', fixes='BDEGA CORKK BRIXX', side=1, across=4.2),
            dict(id='YOSEM3', of='east', fixes='SOOIE FAITH', join=25.0, side=1),
            dict(id='SERFR4', of='south', fixes='FOLET EDDYY', join=10.0, side=1),
            dict(id='PIRAT3', of='ocean', fixes='BRINY ARGGG', join=10.5, side=1)]},
  'katl': {
    '26R': [dict(id='CHPPR1', of='northwest', fixes='MRCHH HIDRO RAIIN KLOWD', side=-1, across=5.0),
            dict(id='ONDRE1', of='northeast', fixes='SMELY VOLTS', join=15.4, side=-1),
            dict(id='OZZZI2', of='east', fixes='CALLA POSEY', join=15.4, side=-1),
            dict(id='GLAVN2', of='west', fixes='STHRN HOGGG RAIIN KLOWD', side=-1, across=5.0)],
    '08L': [dict(id='CHPPR1', of='northwest', fixes='MRCHH JAGRR', join=13.6, side=-1),
            dict(id='GLAVN2', of='west', fixes='STHRN YABBA NAVVY', join=13.6, side=-1),
            dict(id='ONDRE1', of='northeast', fixes='SMELY GAASS', side=-1, across=5.0),
            dict(id='OZZZI2', of='east', fixes='HAARY KILRR GAASS', side=-1, across=5.0)]}}[AIRPORT]
LEVEL = {'ksan': {'27': 4000, '09': 3000}, 'ksfo': {'28R': 3000, '28L': 3000}, 'katl': {'26R': 4000, '08L': 4000}}[AIRPORT]  # feet, where the glide path is met
# true bearings of the places whose flights take each arrival
FROM = {'ksan': [('east', 5, 180), ('ocean', 180, 295), ('north', 295, 365)], 'ksfo': [('east', 40, 118), ('south', 118, 200), ('ocean', 200, 290), ('north', 290, 400)], 'katl': [('northeast', 0, 58), ('east', 58, 160), ('west', 230, 300), ('northwest', 300, 361)]}[AIRPORT]

AKA = {'Tokyo Narita': 'NRT', 'Tokyo': 'HND', 'London Heathrow': 'LHR', 'London': 'LHR', 'Bend': 'RDM', 'Sun Valley': 'SUN', 'Los Cabos': 'SJD', 'SJ-Costa Rica': 'SJO', 'Montreal': 'YUL', 'Washington': 'IAD', 'New York': 'JFK', 'Kona': 'KOA',
       'Paris': 'CDG', 'Dallas': 'DFW', 'Columbus': 'CMH', 'Portland': 'PDX', 'San Jose': 'SJC', 'Pasco': 'PSC', 'Melbourne': 'MEL', 'Bishop': 'BIH', 'Panama City': 'PTY', 'Mexico City': 'MEX', 'Santa Rosa': 'STS', 'Raleigh': 'RDU', 'Arcata': 'ACV',
       'North Bend': 'OTH', 'Jackson': 'JAC', 'Nashville': 'BNA', 'Aspen': 'ASE', 'Ontario': 'ONT', 'Santa Ana': 'SNA', 'Burbank': 'BUR', 'Birmingham': 'BHM', 'Kansas City': 'MCI', 'Jacksonville': 'JAX', 'Monterrey': 'MTY', 'Monterey': 'MRY',
       'Nadi': 'NAN', 'Papeete': 'PPT', 'Sapporo': 'CTS', 'Osaka': 'KIX', 'Loreto': 'LTO', 'Seoul': 'ICN', 'Ho Chi Minh City': 'SGN', 'Cincinnati': 'CVG', 'Kalispell': 'FCA', 'Newark': 'EWR', 'Lihue': 'LIH', 'Kahului': 'OGG', 'Eugene': 'EUG', 'Redding': 'RDD',
       'St. Louis': 'STL', 'Cancun': 'CUN', 'Chicago': 'ORD', 'Houston': 'IAH', 'Delhi': 'DEL', 'Frankfurt': 'FRA', 'Zurich': 'ZRH', 'Istanbul': 'IST', 'Shanghai': 'PVG', 'Taipei': 'TPE', 'Copenhagen': 'CPH', 'Lisbon': 'LIS', 'Tel Aviv': 'TLV', 'Santa Barbara': 'SBA', 'San Luis Obispo': 'SBP', 'Guadalajara': 'GDL', 'Guatemala City': 'GUA', 'San Salvador': 'SAL', 'Manila': 'MNL', 'Singapore': 'SIN', 'Hong Kong': 'HKG'}
if AIRPORT == 'katl': AKA = {**AKA, 'Allentown': 'ABE', 'Bristol': 'TRI', 'Columbia': 'CAE', 'Fayetteville': 'XNA', 'Greer': 'GSP', 'Jacksonville': 'OAJ', 'Knoxville': 'TYS', 'Providence': 'PVD', 'Rochester': 'ROC', 'Springfield': 'SGF'}
ports = [r for r in csv.DictReader(open(sys.argv[2], encoding='utf8')) if r['iata_code'] and r['type'] in ('large_airport', 'medium_airport') and r['scheduled_service'] == 'yes']
code = {r['iata_code']: r for r in ports}
rank = lambda r: (r['type'] != 'large_airport', r['iso_country'] != 'US', r['ident'])
def bearing(name):
    r = code.get(AKA[name]) if name in AKA else min((r for r in ports if r['municipality'].split(',')[0].split(' (')[0] == name), key=rank, default=None)
    if r is None: raise SystemExit(f'where is {name}?')
    a, b = math.radians(HOME[0]), math.radians(float(r['latitude_deg'])); d = math.radians(float(r['longitude_deg']) - HOME[1])
    return math.degrees(math.atan2(math.sin(d) * math.cos(b), math.cos(a) * math.sin(b) - math.sin(a) * math.cos(b) * math.cos(d))) % 360, r['iata_code']
cities = sorted({f[5] for n in ('timetable', 'extras') for f in json.load(open(f'{ROOT}/{n}.json'))['flights'] if f[4] == 1 and f[5]})
towards = {}
for c in cities:
    b, iata = bearing(c); towards[c] = next(o for o, lo, hi in FROM if lo <= b < hi or lo <= b + 360 < hi); print(f'{c} {iata} {b:.0f} {towards[c]}', end='; ')
ways = {end: [{**{k: (round(v * NM) if k in ('across', 'join') else v) for k, v in w.items() if k != 'fixes'}, 'level': LEVEL[end], 'fixes': [[n, *map(round, F(*FIX[n]))] for n in w['fixes'].split()]} for w in all_] for end, all_ in WAYS.items()}
out = dict(source=f'FAA Coded Instrument Flight Procedures, cycle {CYCLE} (public domain); city bearings from OurAirports (public domain)', ways=ways, cities=towards)
json.dump(out, open(f'{ROOT}/arrivals.json', 'w'), separators=(',', ':')); print('\n', CYCLE, HOME, len(cities)); [print(e, w) for e, a in ways.items() for w in a]
