"""Sets the raised roads of public/world-sfo/roads.json on the decks the Flightline model has round the terminals: their heights, and in 's' the runs of corners
(first, last, first, last ...) whose deck structures.py brings and the game need not draw itself. Can be run again on its own result.
Usage: FLIGHTLINE= GROUND= BUILT= decks.py"""
import json, os
import numpy as np
from scipy.spatial import cKDTree
from ground import FLIGHTLINE, GAME, ours
BUILT = os.environ['BUILT']; F = GAME + '/public/world-sfo/roads.json'; NEAR, SOFT, STEEP, AREA = 2.6, 60, .08, (-1500, -1500, 3900, 2700)
source = open(os.path.dirname(os.path.abspath(__file__)) + '/structures.py').read(); WORLD = GAME + '/public/world-sfo'; import struct; from scipy.ndimage import gaussian_filter
exec(source[source.index('# ---- heights'):source.index("stalls = json.load")])

def dense(p, gap=2.):  # corners x, z, height
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]); f = np.unique(np.concatenate([np.linspace(0, s[-1], max(2, int(s[-1] / gap))), s])); return np.stack([np.interp(f, s, p[:, k]) for k in range(3)], 1), np.isin(f, s)
def way(p): d = np.gradient(p[:, :2], axis=0); return d / np.maximum(np.hypot(*d.T), 1e-9)[:, None]

lines = []
for d in json.load(open(BUILT + '/vectors.json'))['deck_roads']:
    p = there(d['path']); p[:, 1] -= np.maximum(land(p[:, [0, 2]]), -3.4); p = p[:, [0, 2, 1]]
    if len(p) > 1 and p[:, 2].max() > 1: lines.append(dense(p)[0])
at = np.concatenate(lines); to = np.concatenate([way(p) for p in lines]); tree = cKDTree(at[:, :2]); roads = json.load(open(F)); metres = drawn = 0
for r in roads:
    p, corner = dense(np.array(r['p'], float).reshape(-1, 3)); r.pop('s', None)
    if p[:, 2].max() < .5: continue
    inside = (p[:, 0] > AREA[0]) & (p[:, 0] < AREA[2]) & (p[:, 1] > AREA[1]) & (p[:, 1] < AREA[3]); w = way(p); best, high = np.full(len(p), 9.), p[:, 2].copy()
    for i, near in enumerate(tree.query_ball_point(p[:, :2], NEAR)):
        near = [j for j in near if abs(to[j] @ w[i]) > .93 and abs(at[j, 2] - p[i, 2]) < 7]
        if near and inside[i]: j = min(near, key=lambda j: np.hypot(*(at[j, :2] - p[i, :2])) + abs(at[j, 2] - p[i, 2]) * .2); best[i], high[i] = np.hypot(*(at[j, :2] - p[i, :2])), at[j, 2]
    on = best < 9; run = np.flatnonzero(np.diff(np.r_[0, on, 0])).reshape(-1, 2)
    for a, b in run:  # no gaps of a few metres, and no scraps
        if b - a < 8: on[a:b] = False
    run = np.flatnonzero(np.diff(np.r_[1, on, 1])).reshape(-1, 2)
    for a, b in run:
        if b - a < 8 and a > 0 and b < len(p): on[a:b] = True; high[a:b] = np.interp(np.arange(a, b), [a - 1, b], [high[a - 1], high[b]])
    if not on.any(): continue
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]); shift = np.where(on, high - p[:, 2], 0); k = np.flatnonzero(on)
    for i in np.flatnonzero(~on): j = k[np.abs(s[k] - s[i]).argmin()]; shift[i] = shift[j] * max(0, 1 - abs(s[j] - s[i]) / SOFT)  # the road it goes on as comes up or down to meet it
    p[:, 2] = np.maximum(p[:, 2] + shift, 0)
    for order in (range(1, len(p)), range(len(p) - 2, -1, -1)):  # and begins to climb soon enough
        step = 1 if order.step > 0 else -1
        for i in order:
            if not on[i]: p[i, 2] = max(p[i, 2], p[i - step, 2] - STEEP * abs(s[i] - s[i - step]))
    edge = np.flatnonzero(np.diff(on.astype(int))); keep = corner.copy(); keep[edge] = keep[edge + 1] = True; keep[::12] = True; index = np.cumsum(keep) - 1
    runs = np.flatnonzero(np.diff(np.r_[0, on, 0])).reshape(-1, 2); r['s'] = [int(v) for a, b in runs for v in (index[a], index[b - 1])]; r['p'] = [round(float(v), 1 if q < 2 else 2) for c in p[keep] for q, v in enumerate(c)]
    metres += s[-1]; drawn += sum(s[b - 1] - s[a] for a, b in runs)
json.dump(roads, open(F, 'w'), separators=(',', ':')); print(sum('s' in r for r in roads), 'roads on decks,', round(drawn), 'of their', round(metres), 'm')
