"""Lays the taxiways of data/ksfo/network.json on the painted centre lines of the Flightline survey: junctions go where the lines meet,
taxiways and the turns off the runways follow the paint's own curves. Run after build_network_sfo.py. Usage: FLIGHTLINE= snap.py   (needs numpy, scipy, shapely)"""
import collections, heapq, json, math
import numpy as np, shapely, shapely.ops
from ground import DATA, FLIGHTLINE, ours
net = json.load(open(DATA + '/network.json')); g = json.load(open(FLIGHTLINE + '/taxi-graph-painted.json'))
at, paint = list(ours(g['nodes'])), []
for e in g['edges']:  # in short pieces, so that a way can begin anywhere along a line
    l = shapely.LineString(ours(e['path'])); n = max(1, math.ceil(l.length / 8)); ids = [e['a'], *range(len(at), len(at) + n - 1), e['b']]; cuts = [l.interpolate(k / n, normalized=True) for k in range(n + 1)]; at += [np.array(p.coords[0]) for p in cuts[1:-1]]
    for k in range(n): paint.append((ids[k], ids[k + 1], np.array(shapely.ops.substring(l, k / n, (k + 1) / n, normalized=True).coords) if n > 1 else np.array(l.coords), e['kind']))
at = np.array(at)
next_ = collections.defaultdict(list); segs = []
for i, (a, b, p, kind) in enumerate(paint):
    L = float(np.linalg.norm(np.diff(p, axis=0), axis=1).sum()); next_[a].append((b, L, i, False)); next_[b].append((a, L, i, True))
    if kind != 'runway': segs += [(p[k], p[k + 1]) for k in range(len(p) - 1) if np.linalg.norm(p[k + 1] - p[k]) > .3]
for i, j in shapely.STRtree(shapely.points(at)).query(shapely.points(at), predicate='dwithin', distance=2.2).T:  # ends that all but meet
    if i != j: next_[int(i)].append((int(j), 1 + float(np.linalg.norm(at[i] - at[j])), None, False))
lines = shapely.linestrings(np.array(segs)); tree = shapely.STRtree(lines); ways = np.array([(b - a) / np.linalg.norm(b - a) for a, b in segs])
corner = shapely.STRtree(shapely.points(at))

def beside(p, way, reach):
    """The nearest painted line running this way: how far to the side it lies, along the normal."""
    near = tree.query(shapely.Point(p), predicate='dwithin', distance=reach); near = near[np.abs(ways[near] @ way) > .985] if len(near) else near
    if not len(near): return None
    d = shapely.distance(lines[near], shapely.Point(p)); k = near[np.argmin(d)]; q = np.array(shapely.line_interpolate_point(lines[k], shapely.line_locate_point(lines[k], shapely.Point(p))).coords[0]); n = np.array([-way[1], way[0]]); return float((q - p) @ n), n

N = {k: np.array(v, float) for k, v in net['nodes'].items()}; pts = lambda e: [N[e['a']], *[np.array(b, float) for b in e['bends']], N[e['b']]]
moved = 0
for _ in range(3):  # each junction to where its lines, as painted, cross
    want = collections.defaultdict(list)
    for e in net['edges']:
        P = pts(e)
        for name, a, b in ((e['a'], P[0], P[1]), (e['b'], P[-1], P[-2])):
            L = np.linalg.norm(b - a)
            if L < 8: continue
            way = (b - a) / L; found = [s for s in (beside(a + way * t, way, 6) for t in np.arange(min(6, L / 3), min(L, 90), 6)) if s]
            if len(found) > 2: want[name].append((found[0][1], float(np.median([s[0] for s in found[:8]]))))
    for name, w in want.items():
        A = np.array([n for n, _ in w] + [[.15, 0], [0, .15]]); b = np.array([d for _, d in w] + [0, 0]); step = np.linalg.lstsq(A, b, rcond=None)[0]
        if np.linalg.norm(step) < 7: N[name] = N[name] + step

def trace(a, b, guide, off, far=1.25, stop=None):
    """The way along the paint from a to b (or to wherever stop says), never further than off from the guide."""
    guide = shapely.LineString(guide); start = [int(i) for i in corner.query(shapely.Point(a), predicate='dwithin', distance=9)]; goal = set() if stop else {int(i) for i in corner.query(shapely.Point(b), predicate='dwithin', distance=9)}
    best = {i: 3 * float(np.linalg.norm(at[i] - a)) for i in start}; heap = [(d, i) for i, d in best.items()]; heapq.heapify(heap); back = {}; end = None; cap = guide.length * far + 30; reach = {}
    while heap:
        d, i = heapq.heappop(heap)
        if d > best.get(i, 1e9) or d > cap: continue
        if stop(at[i]) if stop else i in goal:
            total = d + (0 if stop else 3 * float(np.linalg.norm(at[i] - b)))
            if end is None or total < reach[end]: end = i; reach[i] = total
            if stop: break
        for j, L, k, turned in next_[i]:
            if k is None:
                if d + L < best.get(j, 1e9): best[j] = d + L; back[j] = (i, None, False); heapq.heappush(heap, (d + L, j))
                continue
            if paint[k][3] == 'runway': continue
            if d + L < best.get(j, 1e9) and guide.distance(shapely.Point(at[j])) < off and guide.distance(shapely.Point(paint[k][2][len(paint[k][2]) // 2])) < off: best[j] = d + L; back[j] = (i, k, turned); heapq.heappush(heap, (d + L, j))
    if end is None: return None
    out, i = [at[end]], end
    while i in back:
        j, k, turned = back[i]
        if k is None: out.append(at[j]); i = j; continue
        p = paint[k][2]; out += list(p if turned else p[::-1])[1:]; i = j
    return np.array(out[::-1])

def plain(p, tol): return np.array(shapely.simplify(shapely.LineString(p), tol).coords)
def smooth(p, step=5, times=2):  # hand-placed corners of the survey, eased
    l = shapely.LineString(p); n = max(2, int(l.length // step) + 1); q = np.array([l.interpolate(t, normalized=True).coords[0] for t in np.linspace(0, 1, n)])
    for _ in range(times): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    return q
r1 = lambda p: [round(float(p[0]), 1), round(float(p[1]), 1)]; done = kept = 0
for e in net['edges']:
    a, b = N[e['a']], N[e['b']]; P = pts(e); L = sum(np.linalg.norm(P[i] - P[i - 1]) for i in range(1, len(P)))
    if L < 25 or e['b'][0] == 'x': continue
    t = trace(a, b, P, 9)
    if t is None: kept += 1; continue
    line = shapely.LineString(t); mid = [q for q in smooth(t) if min(np.linalg.norm(q - a), np.linalg.norm(q - b)) > 9]
    q = plain([a, *mid, b], .35); turn = [abs((math.atan2(*(q[i + 1] - q[i])[::-1]) - math.atan2(*(q[i] - q[i - 1])[::-1]) + math.pi) % (2 * math.pi) - math.pi) for i in range(1, len(q) - 1)]
    if line.length > L * 1.12 or (turn and max(turn) > math.radians(48)): kept += 1; continue
    e['bends'] = [r1(p) for p in q[1:-1]]; done += 1
print('taxiways on the paint', done, 'as they were', kept)
for c in net['connectors'].values():  # the holding points too: along the bar, onto the line
    l = next(r for r in net['runways'] if r['id'] == (c.get('line') or net['runways'][0]['id'])); u = np.array(l['u'], float); way = np.array([-u[1], u[0]])
    s = [q for q in (beside(np.array(c['hold'], float) + way * t, way, 4) for t in (-16, -8, 0, 8, 16)) if q]
    if len(s) > 2: d = float(np.median([q[0] for q in s])) * s[0][1]; c['hold'] = r1(np.array(c['hold']) + d)
done, left = 0, []
R = {l['id']: l for l in net['runways']}
for name, c in net['connectors'].items():
    l = R[c.get('line') or net['runways'][0]['id']]; o, u = np.array(l['origin'], float), np.array(l['u'], float); v = np.array([-u[1], u[0]])
    for end, x in c['exits'].items():
        path = [np.array(p, float) for p in x['path']]; way = 1 if end == l['low'] else -1; hold = np.array(c['hold'], float); s0 = (path[0] - o) @ u * way; sh = (hold - o) @ u * way
        t = trace(hold, None, [hold, *path[::-1]], 16, 1.5, lambda p: abs((p - o) @ v) < 1.9 and (p - o) @ u * way < min(s0 + 60, sh - 18))  # the line runs on beside the white one
        if t is None: left.append(f'{name}<{end}'); continue
        q = smooth(t[::-1], 6); s, side = (q[0] - o) @ u, (q[0] - o) @ v; q[0] = o + u * s  # from the middle of the runway
        head = q[2] - q[0]; q = [p for p in q if np.linalg.norm(p - hold) > 12]
        if len(q) < 3 or (head @ u) * way < .9 * np.linalg.norm(head): left.append(f'{name}<{end}*'); continue
        q = plain(q, .25); x['path'] = [r1(p) for p in q]; done += 1
print('turn-offs on the paint', done, 'as they were', len(left), *left)
net['nodes'] = {k: r1(v) for k, v in N.items()}; json.dump(net, open(DATA + '/network.json', 'w'), indent=0)
