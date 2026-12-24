"""public/world-sfo/paint.bin: every painted line of San Francisco's airfield, from the Flightline model, as flat shapes in tiles.
Layout, gzipped: u32 tiles; for each i32 x, i32 z (its centre, metres), then u32 rings and u32 corners, close up and again from afar; then for all of them in turn:
u8 colour of each ring, 128 added for a hole in the one before; u16 corners in each ring; steps between corners x, then z (1/32 m, zigzag, low bytes then high).
Usage: FLIGHTLINE= GROUND= paint.py   (needs numpy, scipy, shapely)"""
import collections, gzip, os, sys
import numpy as np, shapely
from concurrent.futures import ProcessPoolExecutor
from ground import GAME, pieces
TILE, FINE = 256, 32
COLOURS = ['paint_black', 'paint_red', 'paint_white', 'paint_yellow', 'paint_blue']  # painted in this order

def shapes(name):
    out = []
    for m, at, _, ix, _ in pieces('markings'):
        if m == name: t = at[ix]; out.append(shapely.polygons(np.concatenate([t, t[:, :1]], 1)))
    g = np.concatenate(out); g = g[shapely.area(g) > 1e-4]; b = shapely.bounds(g); cell = np.floor((b[:, :2] + b[:, 2:]) / 2 / TILE).astype(int); parts = []
    for c in np.unique(cell, axis=0): parts += [(tuple(c), p) for p in shapely.get_parts(shapely.simplify(shapely.union_all(g[(cell == c).all(1)], grid_size=.004).buffer(0), .03)) if p.area > .03 and p.area / p.length > .02]
    return name, parts

def landside():
    """Public roads and car parks: they have lines of their own in the game."""
    return shapely.STRtree(np.concatenate([shapely.polygons(np.concatenate([at[ix], at[ix][:, :1]], 1)) for m, at, _, ix, _ in pieces('pavement') if m in ('ground_street', 'ground_lot')]))

if __name__ == '__main__':
    town = landside(); tiles = collections.defaultdict(list); count = collections.Counter()
    with ProcessPoolExecutor(4) as pool:
        for name, parts in pool.map(shapes, COLOURS):
            mid = shapely.points([p.representative_point().coords[0] for _, p in parts]); out = np.zeros(len(parts), bool); out[town.query(mid, predicate='within')[0]] = True
            for (c, p), gone in zip(parts, out):
                x, z = p.representative_point().coords[0]
                if gone and not (name != 'paint_white' and p.area > 40): count['landside ' + name] += 1; continue
                tiles[c].append((COLOURS.index(name), p)); count[name] += 1
    def packed(v):  # small steps either way become small numbers, and the bytes that hardly change sit together
        d = np.diff(np.asarray(v, int), prepend=0); z = np.where(d < 0, -2 * d - 1, 2 * d); assert z.max(initial=0) < 65536; z = z.astype(np.uint16); return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
    def rings(list_, cx, cz):
        kind, size, at = [], [], []
        for k, p in list_:
            for hole, r in enumerate((p.exterior, *p.interiors)):
                q = np.round((np.array(r.coords[:-1]) - [cx, cz]) * FINE).astype(int); q = q[np.any(q != np.roll(q, 1, 0), 1)]
                if len(q) < 3:
                    if hole: continue
                    break
                kind.append(k + 128 * bool(hole)); size.append(len(q)); at.append(q)
        q = np.concatenate(at) if at else np.zeros((0, 2), int); assert len(q) < 65536 and np.abs(q).max(initial=0) < 32768; return kind, size, q
    def afar(list_):  # outlines and small marks fade from sight first; bends need fewer corners
        out = []
        for k, p in list_:
            if k == 0 or p.area < 1 or p.area / (p.length / 2) < .1: continue
            q = p.simplify(.12); out += [(k, r) for r in shapely.get_parts(q if q.is_valid and q.area > .8 * p.area else p)]
        return out
    order = lambda a: (a[0], int(a[1].bounds[0] // 16), a[1].bounds[1])
    heads, kinds, sizes, xs, zs, n = b'', [], [], [], [], np.zeros(4, int)
    for (i, j), list_ in sorted(tiles.items()):
        cx, cz = i * TILE + TILE // 2, j * TILE + TILE // 2; list_ = sorted(list_, key=order); heads += np.int32([cx, cz]).tobytes()
        for m, half in enumerate((list_, afar(list_))):
            k, size, q = rings(half, cx, cz); heads += np.uint32([len(k), len(q)]).tobytes(); kinds += k; sizes += size; xs.append(q[:, 0]); zs.append(q[:, 1]); n[2 * m:2 * m + 2] += [len(k), len(q)]
    raw = np.uint32(len(tiles)).tobytes() + heads + np.uint8(kinds).tobytes() + (b'\0' if len(kinds) % 2 else b'') + np.uint16(sizes).tobytes() + packed(np.concatenate(xs)) + packed(np.concatenate(zs))
    out = gzip.compress(raw, 9, mtime=0); open(GAME + '/public/world-sfo/paint.bin', 'wb').write(out)
    print(dict(count)); print(len(tiles), 'tiles; close', n[0], 'rings', n[1], 'corners; afar', n[2], n[3], ';', len(raw) // 1000, 'KB raw', len(out) // 1000, 'KB')
