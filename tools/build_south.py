"""The ways of the planes on Atlanta's southern runways, which are scenery (src/render/southside.ts): back from the gate, out to runway 27R or 9L, and in from 27L or 9R,
along the taxiways of OpenStreetMap. One gate to every taxilane, so that no two meet there. Writes data/katl/south.json. Usage: AIRPORT=katl python3 tools/build_south.py [picture.png]"""
import collections, heapq, json, math, os, sys
import numpy as np
from osm_frame import Frame, load
from scipy.ndimage import gaussian_filter1d
E = load('airfield'); f = Frame(E); STEP = 3.
GATES = [('T5', -195), ('A10', -135), ('A7', 107), ('B12', 168), ('B7', 413), ('C12', 474), ('C9', 717), ('D8', 779), ('D7', 1018), ('E6', 1086)]
stands = {s['id']: s for s in json.load(open('data/katl/network.json'))['closed']}
graph = collections.defaultdict(dict)
for e in E:
    t = e.get('tags', {})
    if t.get('aeroway') not in ('taxiway', 'taxilane') or not e.get('geometry'): continue
    p = [tuple(round(v, 1) for v in f(q['lat'], q['lon'])) for q in e['geometry']]
    for a, b in zip(p, p[1:]):
        if a != b: graph[a][b] = graph[b][a] = math.dist(a, b)
near = lambda x, z, want=lambda q: True: min((q for q in graph if want(q)), key=lambda q: math.dist(q, (x, z)))
def route(start, first, end, cost):
    """Shortest way that never turns by more than a plane can, beginning in the direction `first`."""
    todo = [(0, 0, start, None)]; came = {}; n = 0
    while todo:
        d, _, a, b = heapq.heappop(todo)
        if (a, b) in came: continue
        came[a, b] = None
        if a == end: break
        for c, w in graph[a].items():
            u = np.subtract(c, a) / w; v = np.array(first) if b is None else np.subtract(a, b) / math.dist(a, b)
            if c == b or u @ v < .8: continue
            n += 1; heapq.heappush(todo, (d + w * cost(a, c), n, c, a)); back.setdefault((c, a), (d, b)) if (c, a) not in back or back[c, a][0] > d else None
    assert a == end, (start, end); p = [a]
    while b is not None: p.append(b); a, b = b, back[a, b][1]
    return p[::-1]
def even(p, step=STEP): p = np.array(p, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); t = np.linspace(0, s[-1], max(2, round(s[-1] / step) + 1)); return np.stack([np.interp(t, s, p[:, k]) for k in (0, 1)], 1)
def rounded(a, corner, b, r):
    """From a to b by way of a corner, which is cut by an arc of radius r."""
    a, c, b = (np.array(v, float) for v in (a, corner, b)); u = (a - c) / np.hypot(*(a - c)); v = (b - c) / np.hypot(*(b - c)); half = math.acos(np.clip(u @ v, -1, 1)) / 2; cut = r / math.tan(half); m = (u + v) / np.hypot(*(u + v)) * r / math.sin(half) + c
    p, q = c + u * cut, c + v * cut; t0 = math.atan2(*(p - m)[::-1]); turn = (math.atan2(*(q - m)[::-1]) - t0 + math.pi) % (2 * math.pi) - math.pi; return [a, *(m + r * np.array([math.cos(t0 + turn * k), math.sin(t0 + turn * k)]) for k in np.linspace(0, 1, 14)), b]
def smooth(p): q = even(p); m = gaussian_filter1d(q, 2.2, axis=0, mode='nearest'); m[0], m[-1] = q[0], q[-1]; return even(m)
def thin(p, off=.08):
    keep = [0, len(p) - 1]; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        u = p[b] - p[a]; d = abs(u[0] * (p[a:b, 1] - p[a, 1]) - u[1] * (p[a:b, 0] - p[a, 0])) / max(np.hypot(*u), 1e-6); i = a + int(d.argmax())
        if d.max() > off: keep.append(i); todo += [(a, i), (i, b)]
    return [round(float(v), 1) for i in sorted(set(keep)) for v in p[i]]
out = {'west': [], 'east': []}; drawn = []
for flow, line_up, leave, first in (('west', (2876, 1645), (441, 1965), (-1, 0)), ('east', (-774, 1644), (476, 1965), (1, 0))):
    for gate, x in GATES:
        s = stands[gate]; stop = np.array(s['stop']); nose = np.array([math.cos(s['heading']), math.sin(s['heading'])]); top = near(x, 850, lambda q: abs(q[0] - x) < 12 and q[1] < 1330); low = near(x, 1345, lambda q: abs(q[0] - x) < 12 and q[1] > 1240); lane = top[0]
        corner = stop + nose * (lane - stop[0]) / nose[0]; push = rounded(stop, corner, corner + [0, -36], 28); back = {}
        # joining the runway from the north, never by crossing it
        way = route(top, (0, 1), near(*line_up), lambda a, b: 1. if max(a[1], b[1]) < 1646 else 99.); lane = np.interp(corner[1], [p[1] for p in way[:2]], [p[0] for p in way[:2]]); start = np.array([lane, corner[1] - 36])  # its nose, once it is pushed clear of the bend
        go = [start, *[p for p in way if p[1] > start[1]]]; back = {}
        # those coming in keep to M, and leave L to those going out
        home = route(near(*leave), first, low, lambda a, b: 1.6 if abs(a[1] - 1432) < 14 and abs(b[1] - 1432) < 14 else 1.); home = [p for p in home if p[1] > corner[1] + 75 or p[1] > 1500]
        come = home[:-1] + rounded(home[-1], (lane, corner[1]), stop, 30)
        push = even(push); go, come = smooth(go), smooth(come); drawn += [(push, '#f55'), (go, '#fc3'), (come, '#5cf')]; out[flow].append({'gate': gate, 'push': thin(push), 'out': thin(go), 'in': thin(come)})
        long = lambda p: round(float(np.hypot(*np.diff(p, axis=0).T).sum())); print(flow, gate, 'back', long(push), 'out', long(go), 'in', long(come))
json.dump(out, open('data/katl/south.json', 'w'), separators=(',', ':')); print(os.path.getsize('data/katl/south.json') // 1000, 'KB')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    k = .5; im = Image.new('RGB', (2150, 1500), '#111'); d = ImageDraw.Draw(im)
    for i, (p, c) in enumerate(drawn): d.line([((q[0] + 950) * k, (q[1] - 850) * k + (i >= 30) * 750) for q in p], fill=c, width=1)
    im.save(sys.argv[1])
