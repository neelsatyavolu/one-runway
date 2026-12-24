"""The raised railways of San Francisco, from the Flightline model: the middle line of every track with its height, and the columns
under it, for src/render/viaducts.ts. Usage: BUILT=<its data/build/SFO> rails.py [picture.png]   writes public/world-sfo/rails.json"""
import glob, json, os, struct, sys
from collections import defaultdict
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from ground import FLIGHTLINE, GAME, KINDS, TURN, WIDE, ours
BUILT = os.environ['BUILT']; WORLD = GAME + '/public/world-sfo'
g = np.load(FLIGHTLINE + '/data/cache/SFO/ground_2m.npz'); LOW = gaussian_filter(np.nan_to_num(g['heights'][::4, ::4].astype(float), nan=0.), 8)
def level(p):
    c = np.clip(((p - g['origin']) / 8), 0, np.array(LOW.shape[::-1]) - 2); i = c.astype(int); f = c - i; at = lambda a, b: LOW[i[:, 1] + b, i[:, 0] + a]
    return (at(0, 0) * (1 - f[:, 0]) + at(1, 0) * f[:, 0]) * (1 - f[:, 1]) + (at(0, 1) * (1 - f[:, 0]) + at(1, 1) * f[:, 0]) * f[:, 1]
def there(p): return np.stack([*ours(p[:, [0, 2]]).T, p[:, 1] - level(p[:, [0, 2]])], 1)  # x, z, height over the lie of the land

def meshes(name, want):
    raw = open(f'{BUILT}/bridges/{name}.glb', 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); body = raw[28 + n:]
    def read(i):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; dt = np.dtype(KINDS[a['componentType']]); k = WIDE[a['type']]
        return np.frombuffer(body, dt, count=a['count'] * k, offset=v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], k)
    for node in doc['nodes']:
        for p in doc['meshes'][node['mesh']]['primitives']:
            if doc['materials'][p['material']]['name'] == want: yield read(p['attributes']['POSITION']).astype(float), read(p['indices']).reshape(-1, 3).astype(int)

def lines(name):
    """The middle of every rail: its top is a ribbon, so the short edges are stations along it."""
    found = {.22: [], .08: []}
    for at, ix in meshes(name, 'rail'):
        t = at[ix]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); t = t[n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-9) > .8]
        links = defaultdict(lambda: defaultdict(set)); spot = {}
        for tri in t:
            e = [(np.linalg.norm(tri[k] - tri[k - 1]), k) for k in range(3)]; w, k = min(e); wide = .22 if w > .15 else .08; far = tri[(k + 1) % 3]; m = (tri[k] + tri[k - 1]) / 2
            links[wide][tuple(np.round(m, 2))].add(tuple(np.round(far, 2)))
        for wide, ends in links.items():  # a triangle's lone corner lies half a rail's width from the next station
            keys = list(ends); tree = cKDTree(keys); graph = defaultdict(set)
            for a in keys:
                for far in ends[a]:
                    d, j = tree.query(far); assert d < wide * .5 + .06, (name, wide, d)
                    if keys[j] != a: graph[a].add(keys[j]); graph[keys[j]].add(a)
            free = {frozenset((a, b)) for a in graph for b in graph[a]}; way = lambda a, b: np.subtract(b, a) / np.linalg.norm(np.subtract(b, a))
            while free:  # along unused stretches, never round a sharp corner: that would be the wrong way over a switch
                ends = [k for k in graph if sum(frozenset((k, n)) in free for n in graph[k]) == 1]; a = ends[0] if ends else next(iter(next(iter(free)))); path = [a]
                while True:
                    a = path[-1]; on = [(way(path[-2], a) @ way(a, n) if len(path) > 1 else 1, n) for n in graph[a] if frozenset((a, n)) in free]; best = max(on, default=(0, None))
                    if best[0] < .5: break
                    free.discard(frozenset((a, best[1]))); path.append(best[1])
                found[wide].append(np.array(path))
    return found

def dense(p, gap=2.):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); f = np.arange(0, s[-1], gap); return np.stack([np.interp(f, s, p[:, k]) for k in range(3)], 1)
def thin(p, far=.07):
    if len(p) < 3: return p
    c = p[-1] - p[0]; t = np.clip((p - p[0]) @ c / max(c @ c, 1e-9), 0, 1); d = np.linalg.norm(p - p[0] - t[:, None] * c, axis=1); k = int(d.argmax())
    return p[[0, -1]] if d[k] < far else np.concatenate([thin(p[:k + 1]), thin(p[k:])[1:]])

tracks = []; NAMES = ('2-2', '2-3', '2-4', '3-3', 'surface-rail')
for name in NAMES:
    f = lines(name); movers = f[.22]; tracks += [('mover', p - [0, .35, 0]) for p in movers]
    near = cKDTree(np.concatenate([dense(p) for p in movers])) if movers else None
    rails = [p for p in f[.08] if near is None or np.median(near.query(dense(p))[0]) > 2.2]  # the thin rails beside a mover's own are its power rails
    trees = [cKDTree(dense(b, .5)) for b in rails]
    for i, a in enumerate(rails):  # every rail with its fellow 1.56 m to its right: the middle of the track lies between
        q = dense(a, 4.); q = np.concatenate([q, a[-1:]]); way = np.gradient(q, axis=0); right = np.stack([-way[:, 2], way[:, 0]], 1) / np.linalg.norm(way[:, [0, 2]], axis=1)[:, None]; mid = q + np.stack([right[:, 0], np.zeros(len(q)), right[:, 1]], 1) * .78
        far = np.min([t.query(q + (mid - q) * 2)[0] for j, t in enumerate(trees) if j != i], axis=0) if len(trees) > 1 else np.full(len(q), 9.); on = far < .35
        if on.mean() < .8: continue
        tracks.append(('rail' if name != 'surface-rail' else 'ground', mid[np.flatnonzero(on)[0]:np.flatnonzero(on)[-1] + 1] - [0, .28, 0]))
# pieces cut at the edges of a tile go together again
joined = True
while joined:
    joined = False
    for i in range(len(tracks)):
        for j in range(i + 1, len(tracks)):
            (k, a), (l, b) = tracks[i], tracks[j]
            if k != l: continue
            for p in (a, a[::-1]):
                for q in (b, b[::-1]):
                    if not joined and np.linalg.norm(p[-1] - q[0]) < .4 and np.dot(p[-1] - p[-2], q[1] - q[0]) > 0: tracks[i] = (k, np.concatenate([p, q[1:]])); del tracks[j]; joined = True
            if joined: break
        if joined: break

every = np.concatenate([dense(p) for _, p in tracks]); tree = cKDTree(every[:, [0, 2]]); columns = []
for name in NAMES[:4]:
    for at, ix in meshes(name, 'concrete_structure'):
        _, w = np.unique(np.round(at, 2), axis=0, return_inverse=True); w = w.ravel(); e = w[ix]; c = connected_components(coo_matrix((np.ones(len(ix) * 2), (e[:, [0, 1]].ravel(), e[:, [1, 2]].ravel())), (w.max() + 1,) * 2), False)[1][w]
        for k in np.unique(c):
            p = np.unique(np.round(at[c == k], 2), axis=0)
            if len(p) != 8: continue
            low, high = p[:, 1].min(), p[:, 1].max(); q = p[p[:, 1] < low + .01][:, [0, 2]]
            if len(q) != 4 or not .75 < high - low < .85: continue
            m = q.mean(0); o = q[np.argsort(np.arctan2(*(q - m).T))]; u, v = o[1] - o[0], o[2] - o[1]; long, short = (u, v) if np.linalg.norm(u) > np.linalg.norm(v) else (v, u); r = np.linalg.norm(short) / 1.9
            if not .6 < r < 1.1 or np.linalg.norm(long) < 2.5: continue
            d, j = tree.query(m)
            if d > np.linalg.norm(long) / 2 + 1 or not .8 < every[j, 1] - high < 2.6: continue
            t = there(np.array([[m[0], high, m[1]]]))[0]; way = TURN @ (long / np.linalg.norm(long)); columns.append([t[0], t[1], t[2], np.linalg.norm(long) / 2, r, np.arctan2(way[1], way[0])])
tracks = [(k, p) for k, p in tracks if ours(p[:, [0, 2]])[:, 0].min() > -1000]
KIND = {'mover': 0, 'rail': 1, 'ground': 2}; out = {'tracks': [], 'columns': [round(float(v), 2) for c in columns for v in c]}; total = defaultdict(float)
for k, p in sorted(tracks, key=lambda t: (t[0], -len(t[1]))):
    q = there(thin(p)); total[k] += np.linalg.norm(np.diff(q, axis=0), axis=1).sum(); out['tracks'].append({'k': KIND[k], 'p': [round(float(v), 2) for r in q for v in r]})

# ---- where the trains run: the two people mover circuits with their stops, and BART in from either tunnel and out by the other
def path(name, line, a=0, b=None, stops=()):
    raw = json.load(open(f'{FLIGHTLINE}/viewer/src/trains/{name}-track.json'))['paths'][line]; p = np.cumsum(np.array(raw['xyz'], float).reshape(-1, 3) / 100, axis=0); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); b = len(p) - 1 if b is None else b
    marks = sorted(v for n, v in raw['stations'].items() if n in stops or stops == 'all'); cuts = [s[a], *marks, s[b]]; pieces = []
    for u, v in zip(cuts, cuts[1:]):
        f = np.unique([u, *s[(s > u) & (s < v)], v]); pieces.append(thin(np.stack([np.interp(f, s, p[:, k]) for k in range(3)], 1), .05))
    q = np.concatenate([pieces[0], *[x[1:] for x in pieces[1:]]]); q = there(q); q[:, 2] -= DROP[name]; at = np.cumsum([len(x) - 1 for x in pieces])[:-1]; arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    return {'p': [round(float(v), 2) for r in q for v in r], 'stops': [round(float(arc[i]), 1) for i in at], 'back': raw.get('turnback', 0)}
DROP = {'airtrain': 0, 'trains': 0}; T = json.load(open(f'{FLIGHTLINE}/viewer/src/trains/trains-track.json'))['paths']
out['mover'] = [path('airtrain', 'SI-Red', stops='all'), path('airtrain', 'SI-Blue', stops='all')]
def leg(line, stop): t = T[line]['tunnels']; return path('trains', line, 0, t[0][0], (stop,)) if line.startswith(stop) else path('trains', line, t[-1][1], None, (stop,))
out['bart'] = [[leg('N/Y10-1', 'Y10-1'), leg('Y10-1/W40-3', 'Y10-1')], [leg('W40-3/Y10-2', 'Y10-2'), leg('Y10-2/N', 'Y10-2')]]
for r in [*out['mover'], *sum(out['bart'], [])]:
    q = np.array(r['p']).reshape(-1, 3); near = cKDTree(np.concatenate([there(dense(p)) for _, p in tracks])); d = near.data[near.query(q)[1]]; ok = np.linalg.norm(d[:, :2] - q[:, :2], axis=1) < 1.5; print(len(q), 'corners', round(float(np.linalg.norm(np.diff(q, axis=0), axis=1).sum())), 'm, stops', r['stops'], 'on a deck', round(float(ok.mean()), 2), 'above it', np.percentile(q[ok, 2] - d[ok, 2], [5, 50, 95]).round(2) if ok.any() else '')
# past the ends of the decks BART runs on a bank, and Caltrain's two tracks lie on the ground all the way
decks = cKDTree(np.concatenate([there(dense(p))[:, :2] for _, p in tracks])); beds = []
for r in sum(out['bart'], []):
    q = np.array(r['p']).reshape(-1, 3); q[:, 2] = np.maximum(q[:, 2], .33); r['p'] = [round(float(v), 2) for x in q for v in x]; f = dense(q); off = decks.query(f[:, :2])[0] > 1.5; cuts = np.flatnonzero(np.diff(np.r_[0, off.astype(int), 0]))
    beds += [(3, f[max(0, a - 1):b + 1] - [0, 0, .28]) for a, b in zip(cuts[::2], cuts[1::2]) if b - a > 5]
for raw in json.load(open(f'{FLIGHTLINE}/viewer/src/trains/caltrain-track.json'))['paths'].values():
    p = there(np.cumsum(np.array(raw['xyz'], float).reshape(-1, 3) / 100, axis=0)); near = np.flatnonzero(np.hypot(p[:, 0] - 1700, p[:, 1] - 450) < 6000); q = p[near[0]:near[-1] + 1]; q[:, 2] = np.maximum(q[:, 2] - .28, .05); beds.append((2, q))
for k, q in beds: q = thin(q); out['tracks'].append({'k': k, 'p': [round(float(v), 2) for r in q for v in r]}); print('bed', k, len(q), q[0].round().tolist(), q[-1].round().tolist(), q[:, 2].min().round(1), q[:, 2].max().round(1))
json.dump(out, open(WORLD + '/rails.json', 'w'), separators=(',', ':')); print({k: round(v) for k, v in total.items()}, 'metres;', len(tracks), 'tracks', sum(len(t['p']) // 3 for t in out['tracks']), 'stations', len(columns), 'columns', os.path.getsize(WORLD + '/rails.json') // 1000, 'KB')
if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (1500, 1450)); d = ImageDraw.Draw(im); at = lambda x, z: ((x + 1600) * .48, (z + 500) * .48)
    for t in out['tracks']: p = np.array(t['p']).reshape(-1, 3); d.line([at(*r[:2]) for r in p], fill=['cyan', 'orange', 'lime', 'yellow'][t['k']])
    for c in columns: x, z = at(c[0], c[1]); d.ellipse((x - 1, z - 1, x + 1, z + 1), fill='red')
    im.save(sys.argv[1])
