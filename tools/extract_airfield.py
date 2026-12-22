"""FAA diagram -> data/ksan/airfield.json, in the runway frame.

Frame: metres. x runs along the runway from the runway 09 pavement end (0) to the 27 end (2865.4);
z is the distance from the centreline, positive to the south (the terminals), y is up.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from parse_diagram import shapes, area

ROOT = os.path.join(os.path.dirname(__file__), '..', 'data', 'ksan')
LENGTH, WIDTH = 9401 * 0.3048, 200 * 0.3048
found = shapes(os.path.join(ROOT, 'reference', 'diagram.svg'))
GREY, BLACK = 'rgb(81.', 'rgb(0%, 0%, 0%)'

runway = max((s for s in found if s[0] == BLACK), key=lambda s: sum(map(area, s[3])))[3][0]
# the centreline by least squares through the outline, then its ends from the outline's extent
n = len(runway); mx = sum(p[0] for p in runway) / n; my = sum(p[1] for p in runway) / n
sxx = sum((p[0]-mx)**2 for p in runway); syy = sum((p[1]-my)**2 for p in runway); sxy = sum((p[0]-mx)*(p[1]-my) for p in runway)
ang = 0.5 * math.atan2(2*sxy, sxx - syy)
ux, uy = math.cos(ang), math.sin(ang)
if uy > 0: ux, uy = -ux, -uy           # toward the 27 end: up the page (east)
along = [(p[0]-mx)*ux + (p[1]-my)*uy for p in runway]; side = [-(p[0]-mx)*uy + (p[1]-my)*ux for p in runway]
lo, hi = min(along), max(along); mid = (min(side) + max(side)) / 2
scale = LENGTH / (hi - lo)
south = 1 if (-uy) * 1.0 > 0 else -1   # page +x is south
def place(p):
    a = (p[0]-mx)*ux + (p[1]-my)*uy - lo
    s = (-(p[0]-mx)*uy + (p[1]-my)*ux - mid) * south
    return [round(a * scale, 1), round(s * scale, 1)]

def simple(r, eps=0.4):
    out = [r[0]]
    for p in r[1:]:
        if math.dist(p, out[-1]) > eps: out.append(p)
    return out if math.dist(out[0], out[-1]) > eps else out[:-1]

pavement, buildings = [], []
for fill, _, _, rings in found:
    if fill is None: continue
    for r in rings:
        a = area(r) * scale * scale
        q = simple([place(p) for p in r])
        inside = all(-300 < x < 3100 and -900 < z < 900 for x, z in q)
        if not inside or len(q) < 3: continue
        if fill.startswith(GREY): pavement.append(q)
        elif fill == BLACK and a > 550 and r is not runway: buildings.append(q)
json.dump({'source': 'FAA airport diagram AL-373, 24 Dec 2026 to 21 Jan 2027 (public domain)',
           'length': round(LENGTH, 1), 'width': round(WIDTH, 1), 'metres_per_point': round(scale, 4),
           'width_drawn': round((max(side)-min(side))*scale, 1), 'pavement': pavement, 'buildings': buildings},
          open(os.path.join(ROOT, 'airfield.json'), 'w'))
print('m/pt', round(scale, 4), 'from the latitude grid', round(1852 * 0.5 * 0.9966 / 130.85, 4), 'pavement', len(pavement), 'buildings', len(buildings))
for b in buildings:
    xs = [p[0] for p in b]; zs = [p[1] for p in b]
    print(' building', len(b), 'x', min(xs), max(xs), 'z', min(zs), max(zs))

# a picture to check by eye
W, H, s = 3300, 1500, 1
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -720 3150 1330" width="3150" height="1330"><rect x="-150" y="-720" width="3150" height="1330" fill="#7f8f63"/>']
poly = lambda r, c: f'<polygon points="{" ".join(f"{x},{z}" for x, z in r)}" fill="{c}"/>'
svg += [poly(r, '#b9b9b4') for r in pavement] + [f'<rect x="0" y="{-WIDTH/2}" width="{LENGTH}" height="{WIDTH}" fill="#333"/>'] + [poly(r, '#7b3f2f') for r in buildings]
for x in range(0, 2901, 100): svg.append(f'<path d="M{x} -720V610" stroke="#0003" stroke-width="{2 if x%500==0 else .7}"/><text x="{x+3}" y="-700" font-size="22">{x}</text>')
for z in range(-700, 601, 100): svg.append(f'<path d="M-150 {z}H3000" stroke="#0003" stroke-width=".7"/><text x="-145" y="{z-3}" font-size="22">{z}</text>')
open('/tmp/airfield.svg' if len(sys.argv) < 2 else sys.argv[1], 'w').write('\n'.join(svg) + '</svg>')
