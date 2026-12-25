"""When each arrival usually touches down:  python3 -I tools/landings.py <the DOT's on-time table, a whole month>.csv

Adds an eighth value to every arrival in data/<airport>/timetable.json: minutes from touchdown to its scheduled time at the gate, the
median of that flight's month. Below zero: it usually lands after it should have been at the gate. Run it after the timetable scripts.
Flights the table does not have get the usual figure of their kind: the longest routes for wide-body planes, all routes for the others.
"""
import collections, csv, json, sys
from pathlib import Path
from statistics import median
ROOT, WIDE = Path(__file__).resolve().parent.parent, {'a332', 'a333', 'a339', 'a359', 'a35k', 'a388', 'b763', 'b764', 'b772', 'b77l', 'b77w', 'b788', 'b789', 'b78x', 'b748'}
FAR, FEW, LATEST, SOONEST = 2200, 5, -15, 30  # miles; days it has to have flown; and later than that its plane would miss its next flight
mins = lambda t: int(t.zfill(4)[:2]) * 60 + int(t.zfill(4)[2:])
apart = lambda a, b: (a - b + 720) % 1440 - 720
rows = [r for r in csv.DictReader(open(sys.argv[1], encoding='latin1')) if r['Dest'] in ('SAN', 'SFO', 'ATL') and r['WheelsOn']]
for name, dot in (('ksan', 'SAN'), ('ksfo', 'SFO'), ('katl', 'ATL')):
    path = ROOT / f'data/{name}/timetable.json'; table = json.load(open(path)); days = collections.defaultdict(list); every, far = [], []
    for r in rows:
        if r['Dest'] != dot: continue
        early = apart(mins(r['CRSArrTime']), mins(r['WheelsOn'])); every.append(early); (far.append(early) if float(r['Distance']) >= FAR else None)
        days[int(r['Flight_Number_Reporting_Airline']), r['OriginCityName'].split(',')[0].split('/')[0]].append((mins(r['CRSArrTime']), early))
    usual, usual_far, known = round(median(every)), round(median(far)), 0
    for f in table['flights']:
        del f[7:]
        if f[4] != 1: continue
        own = [e for t, e in days[int(f[0][3:]), f[5]] if abs(apart(t, f[3])) < 60]; known += len(own) >= FEW
        f.append(max(LATEST, min(SOONEST, round(median(own)))) if len(own) >= FEW else usual_far if f[2] in WIDE else usual)
    path.write_text(json.dumps(table, ensure_ascii=False, separators=(',', ':')) + '\n')
    got = sorted(f[7] for f in table['flights'] if f[4] == 1); print(name, len(got), 'arrivals,', known, 'by their own record; others', usual, 'or', usual_far, '; spread', got[::max(1, len(got) // 12)])
    for hour in range(5, 9): print('  ', hour, [sum(1 for f in table['flights'] if f[4] == 1 and (f[3] - e * f[7]) // 10 == hour * 6 + k) for e in (0, 1) for k in range(6)])
