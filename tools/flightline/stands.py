"""data/ksfo/marks.json: where the lead-in line of each gate really ends and which way it runs, from the Flightline survey of San Francisco. Usage: FLIGHTLINE= stands.py"""
import glob, json, math
import numpy as np
from ground import DATA, FLIGHTLINE, ours
F = FLIGHTLINE + '/airports/sfo/lines/stands/'; all_ = {s['id']: s for s in json.load(open(F + 'stands.json'))['stands']}
for f in sorted(glob.glob(F + 'z*.json')):  # corrected by eye, zone by zone
    for s in json.load(open(f))['stands']:
        if s['id'] in all_ and 'stop' in s: all_[s['id']]['stop'] = s['stop']
out = {}
for s in all_.values():
    if not s['ref']: continue
    a = math.radians(s['heading'] - 90); stop = ours([s['stop']])[0]; back = ours([[s['stop'][0] - math.cos(a), s['stop'][1] - math.sin(a)]])[0]
    out.setdefault(s['ref'], []).append([round(float(stop[0]), 2), round(float(stop[1]), 2), round(math.atan2(*(stop - back)[::-1]), 4)])
json.dump(dict(sorted(out.items())), open(DATA + '/marks.json', 'w'), separators=(',', ':')); print(len(out), 'gates', sum(len(v) for v in out.values()), 'marks')
