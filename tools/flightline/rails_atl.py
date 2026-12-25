"""Atlanta's trains: the SkyTrain from the terminal to the car hire centre and back, and MARTA in and out of its last station. Where they run is OpenStreetMap's; how high,
the Flightline model's bridges. Writes public/world-atl/rails.json for src/render/trains.ts. Usage: AIRPORT=katl FLIGHTLINE= GROUND= BUILT= rails_atl.py, then tools/town.mjs"""
import collections, glob, heapq, io, json, math, os, struct, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import ground
from ground import CACHE, FLIGHTLINE, WORLD, ours, pieces
from osm_frame import Frame, load
from scipy.ndimage import gaussian_filter, median_filter
from scipy.spatial import cKDTree
from ground import AREA, KINDS, WIDE
STEP = 6.  # metres between points
f = Frame(load('airfield')); ways = {e['id']: [tuple(round(v, 1) for v in f(q['lat'], q['lon'])) for q in e['geometry']] for e in load('rail') if len(e.get('geometry') or []) > 1}; tags = {e['id']: e.get('tags', {}) for e in load('rail')}
def chain(ids):
    p = list(ways[ids[0]]); p = p[::-1] if math.dist(p[0], ways[ids[1]][0]) < .5 or math.dist(p[0], ways[ids[1]][-1]) < .5 else p
    for i in ids[1:]: q = ways[i]; q = q if math.dist(q[0], p[-1]) < math.dist(q[-1], p[-1]) else q[::-1]; assert math.dist(q[0], p[-1]) < 1, i; p += q[1:]
    return p
def even(p): p = np.array(p, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); t = np.linspace(0, s[-1], int(s[-1] / STEP) + 1); return np.stack([np.interp(t, s, p[:, k]) for k in (0, 1)], 1)
# upward faces of the bridges and their rails, as heights over the lie of the land the buildings were set on
source = open(HERE + '/structures.py').read(); part = source[source.index('g = np.load(FLIGHTLINE'):source.index('def there(p)')]; exec(part)
def tops(want):
    out = []
    for m, at, y, ix, _ in pieces('bridges'):
        if m not in want: continue
        t = np.concatenate([at[ix], y[ix][..., None]], -1); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); up = np.abs(n[:, 2]) > .9 * np.linalg.norm(n, axis=1); t = t[up & (np.linalg.norm(n, axis=1) > .02)]
        for w in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.9, .05, .05), (.05, .9, .05), (.05, .05, .9), (.45, .45, .1), (.45, .1, .45), (.1, .45, .45)): out.append(np.einsum('nkd,k->nd', t, w))
    return np.concatenate(out)
inv = np.linalg.inv(ground.TURN); raw = lambda q: (q - ground.SHIFT) @ inv.T  # back into the model's own frame, where its ground is known
def height(p, tree, z, off, reach):
    """How far over the land the track lies: the deck by it, or the ground's own height where there is none."""
    low = level(raw(p)); h = np.full(len(p), np.nan)
    for i, near in enumerate(tree.query_ball_point(p, reach)):
        v = z[near] - low[i]; v = v[v > 1.2]
        if len(v): h[i] = np.percentile(v, 60)
    known = np.isfinite(h); far = cKDTree(p[known]).query(p)[0] if known.any() else np.full(len(p), 1e9); h = np.where(known, h + off, np.where(far < 26, np.interp(np.arange(len(p)), np.flatnonzero(known), h[known] + off) if known.any() else .5, .5))
    return gaussian_filter(median_filter(h, 7, mode='nearest'), 2.5, mode='nearest')
pack = lambda p, h, stops, back=0: {'p': [round(float(v), 2) for (x, z), y in zip(p, h) for v in (x, z, y)], 'stops': [round(float(s), 1) for s in stops], 'back': back}
deck = tops(('concrete_structure', 'deck_road')); rail = tops(('rail',)); dt, rt = cKDTree(deck[:, :2]), cKDTree(rail[:, :2]); print(len(deck), 'on decks', len(rail), 'on rails')
out_ = even(chain([234081498, 234081473, 905993397, 234081507, 905993395, 234081469, 198550819, 707321675])); home = even(chain([234081505, 234081502, 905993394, 234081499, 905993396, 234081493, 62332126])); END = 43
both = np.concatenate([out_, home]); h = np.concatenate([height(p, dt, deck[:, 2], .1, 1.6) for p in (out_, home)]); arc = lambda p: np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); s = arc(both); at = lambda p, lo: lo + arc(p)[np.hypot(*(p - [-1328, 597]).T).argmin()]
L1 = arc(out_)[-1]; stops = [END, at(out_, 0), L1 - END, at(home, s[len(out_)])]; print('SkyTrain', round(s[-1]), 'm, stops', np.round(stops), 'height', np.percentile(h, [0, 10, 50, 90, 100]).round(1))
rails = {'tracks': [], 'columns': [], 'mover': [pack(both, h, stops, END)], 'bart': []}
# MARTA: from the buffers as far as the trains are followed, each track by itself
graph = collections.defaultdict(dict)
for i, p in ways.items():
    if tags[i].get('railway') == 'subway':
        for a, b in zip(p, p[1:]): graph[a][b] = graph[b][a] = math.dist(a, b)
def track(start, ban):
    best, todo, came = {start: 0}, [(0, start, None)], {}
    while todo:
        d, a, b = heapq.heappop(todo)
        if a in came: continue
        came[a] = b
        if d > 3400: break
        for c, w in graph[a].items():
            turn = 1 if b is None else np.dot(np.subtract(a, b), np.subtract(c, a)) / (math.dist(a, b) * w + 1e-9)
            if c not in ban and turn > .9 and d + w * (1 if turn > .999 else 1.02) < best.get(c, 1e9): best[c] = d + w; heapq.heappush(todo, (best[c], c, a))
    p = [a]
    while came[p[-1]] is not None: p.append(came[p[-1]])
    return p
a = track((-706.1, 1296.0), set()); b = track((-719.6, 1296.0), set(a)); half = 8 * 22.9 / 2
for p in (a, b):
    p = even(p); y = height(p, rt, rail[:, 2], .05, 2.2); n = arc(p)[-1]; print('MARTA', round(n), 'm from', p[0].round(), 'to', p[-1].round(), 'height', np.percentile(y, [0, 10, 50, 90, 100]).round(1)); rails['bart'].append([pack(p, y, [n - half - 8]), pack(p[::-1], y[::-1], [half + 8])])
json.dump(rails, open(WORLD + '/rails.json', 'w'), separators=(',', ':')); print(os.path.getsize(WORLD + '/rails.json') // 1000, 'KB')
