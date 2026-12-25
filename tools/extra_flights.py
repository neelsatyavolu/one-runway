"""Makes up flights for the quiet spells of the day:  python3 -I tools/extra_flights.py <the DOT's on-time table>.csv

Writes data/<airport>/extras.json. The real timetable is left as it is. Where one direction has few flights for a quarter of an hour, and the
airport as a whole is not busy, flights are put into the gaps until there are enough, never more. Each has the airline, city and type of
a real one, a number nobody uses there, and an hour at which that route could be flown: nobody leaves home at three in the morning.
In the dead of night only cargo and private jets come. Record their callsigns afterwards (README, "Flights and voices").
"""
import csv, json, random, re, sys
from pathlib import Path
from statistics import median
ROOT, DAY = Path(__file__).resolve().parent.parent, '2026-09-24'
CODE = {'WN': 'SWA', 'AS': 'ASA', 'OO': 'SKW', 'UA': 'UAL', 'DL': 'DAL', 'AA': 'AAL', 'F9': 'FFT', 'B6': 'JBU', 'HA': 'HAL', 'YX': 'RPA', 'OH': 'JIA', 'MQ': 'ENY'}
HALF = 8  # minutes either side that count as "around then"
# enough: flights one way around then; busy: real ones both ways around then, from which nothing is added; apart: least minutes between two
# hours: when passengers fly, arrivals and departures; dim: minutes at both ends of that day with half as many; night: minutes between two at night, arrivals and departures
PORTS = {
    'ksan': dict(dot='SAN', seed=3, enough=4, busy=10, apart=3, hours=((350, 1480), (382, 1385)), night=(20, None)),  # no takeoffs from 23:30 to 6:30
    'katl': dict(dot='ATL', seed=7, enough=5, busy=14, apart=2, hours=((350, 1480), (350, 1440)), night=(17, 21)),
    'ksfo': dict(dot='SFO', seed=5, enough=5, busy=16, apart=2, hours=((350, 1480), (350, 1450)), night=(17, 21)),
}
SMALL = {'b737', 'b738', 'b712', 'b739', 'b38m', 'b39m', 'a319', 'a320', 'a321', 'a20n', 'a21n', 'bcs3', 'e75l', 'b752', 'crj2', 'crj7', 'crj9'}
OWN = {'FDX': [('b763', 1)], 'EJA': [('c68a', 2), ('e55p', 1)]}
mins = lambda t: int(t.zfill(4)[:2]) * 60 + int(t.zfill(4)[2:])
near = lambda a, b: abs((a - b + 720) % 1440 - 720)

rows = [r for r in csv.DictReader(open(sys.argv[1], encoding='latin1')) if r['FlightDate'] == DAY]
for name, at in PORTS.items():
    r_, real = random.Random(at['seed']), json.load(open(ROOT / f'data/{name}/timetable.json'))['flights']
    for f in real:
        if f[4] == 1: f[3] = (f[3] - f[7]) % 1440  # when it lands, not when it should be at the gate
    # how far the clocks at both ends move during the flight, by city and direction
    number, moves = {}, {}
    for r in rows:
        for arr, here in ((1, r['Dest']), (0, r['Origin'])):
            if here == at['dot'] and r['Reporting_Airline'] in CODE: number[CODE[r['Reporting_Airline']] + r['Flight_Number_Reporting_Airline'], arr] = (mins(r['CRSArrTime']) - mins(r['CRSDepTime'])) % 1440
    for f in real:
        if (f[0], f[4]) in number: moves.setdefault((f[5], f[4]), []).append(number[f[0], f[4]])
    moves = {k: median(v) for k, v in moves.items()}
    used, out = {f[0] for f in real} | set(re.findall(r'[A-Z]{3}\d+', ' '.join(f"{c}{n}" for c, ns in {'EJA': [212, 238, 265, 317, 344, 382, 409, 436, 471, 505, 528, 563, 591, 624, 657, 689, 712, 745, 778, 803, 836, 861, 894, 927], 'FDX': [343, 804, 821, 732, 1422, 1408, 612, 957]}.items() for n in ns))), []
    def fresh(like):
        line, n = like[:3], int(like[3:])
        for w in range(40, 4000, 40):
            q = [k for k in range(max(100, n - w), n + w) if f'{line}{k}' not in used and k % 100]
            if q: k = f'{line}{r_.choice(q)}'; used.add(k); return k
    def possible(t, city, arr):
        there = (t - moves[city, arr]) % 1440 if arr else (t + moves[city, arr]) % 1440
        return 345 <= there <= 1370 if arr else there >= 300 or there <= 45  # leaves between 5:45 and 22:50, or gets there between 5:00 and 0:45
    def passenger(t, arr):
        around = [f for f in real + out if near(f[3], t) < 45]
        fit = [f for f in real if f[4] == arr and f[2] in SMALL and (f[5], arr) in moves and f[1] not in OWN and possible(t, f[5], arr) and not any(g[5] == f[5] for g in around)
               and sum(1 for g in out if g[5] == f[5]) < 4]
        if not fit: return None
        f = r_.choice(fit); return [fresh(f[0]), f[1], f[2], t, arr, f[5], '']
    def other(t, arr):
        line = r_.choice(['FDX', 'FDX', 'EJA']); kinds, weights = zip(*OWN[line]); return [fresh('FDX1200' if line == 'FDX' else 'EJA500'), line, r_.choices(kinds, weights)[0], t, arr, '', '']
    for arr, (first, last), night in ((1, at['hours'][0], at['night'][0]), (0, at['hours'][1], at['night'][1])):
        same = lambda: [f[3] for f in real + out if f[4] == arr]
        t = [m % 1440 for m in range(first, last)]; r_.shuffle(t)
        # the widest gaps first
        while True:
            now, best = same(), None
            for m in t:
                edge = near(m, first) < 40 and m >= first or near(m, last) < 70
                if sum(near(m, q) <= HALF for q in now) >= (at['enough'] // 2 if edge else at['enough']) or sum(near(m, f[3]) <= HALF for f in real) >= at['busy']: continue
                room = min(near(m, q) for q in now)
                if room >= at['apart'] and (best is None or room > best[0]): best = (room, m)
            if not best: break
            t.remove(best[1]); f = passenger(best[1], arr)
            if f: out.append(f)
        if night:
            m = last % 1440 + night
            while m < first - night / 2:
                k = m + r_.randint(-4, 4); m += night
                if min(near(k, q) for q in same()) >= night / 2: out.append(other(k, arr))
    out.sort(key=lambda f: (f[3], f[0])); assert len({f[0] for f in out}) == len(out)
    (ROOT / f'data/{name}/extras.json').write_text('{"flights":[\n' + ',\n'.join(json.dumps(f, ensure_ascii=False) for f in out) + '\n]}\n')
    print(name, len(out), 'made up')
    for arr in (1, 0):
        c = lambda l: [sum(1 for f in l if f[4] == arr and h * 30 <= f[3] < h * 30 + 30) for h in range(48)]
        print(' arrivals' if arr else ' departures', ' '.join(f'{a}+{b}' if b else str(a) for a, b in zip(c(real), c(out))))
