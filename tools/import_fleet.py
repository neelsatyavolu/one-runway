"""Copies plane models and liveries from the Flightline project: import_fleet.py <flightline>/viewer/public/models type:AAA,BBB ..."""
import json, shutil, sys
from pathlib import Path
src, here = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'public'
theirs, ours = json.loads((src / 'liveries/index.json').read_text()), json.loads((here / 'liveries/index.json').read_text())
for want in sys.argv[2:]:
    t, codes = want.split(':'); (here / 'liveries' / t).mkdir(exist_ok=True)
    for end in ('.flam', '.hi.flam'):
        if not (here / 'models' / (t + end)).exists(): shutil.copy(src / 'aircraft' / (t + end), here / 'models')
    for a in codes.split(','):
        if a in ours.get(t, {}): continue
        for end in ('.webp', '.small.webp'): shutil.copy(src / 'liveries' / t / (a + end), here / 'liveries' / t)
        ours.setdefault(t, {})[a] = theirs.get(t, {}).get(a, {})
lamps, known = here / 'models/lights.json', json.loads((src / 'aircraft/lights.json').read_text())
lamps.write_text(json.dumps({**json.loads(lamps.read_text()), **{w.split(':')[0]: known[w.split(':')[0]] for w in sys.argv[2:]}}, separators=(',', ':')))
(here / 'liveries/index.json').write_text(json.dumps(ours, separators=(',', ':')))
