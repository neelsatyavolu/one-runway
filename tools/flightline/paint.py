"""public/world-*/paint.bin: every painted line of an airfield, from the Flightline model, as flat shapes in tiles.
Layout, gzipped: u32 tiles; for each i32 x, i32 z (its centre, metres), then u32 rings and u32 corners; then for all of them in turn:
u8 colour of each ring, 128 added for a hole in the one before, and 32 if it is drawn from afar as it is, 64 if with fewer corners; u16 corners in each ring;
steps between corners x, then z (1/32 m, zigzag, low bytes then high); a bit for each corner of the rings with fewer, set if it stays.
Usage: AIRPORT= FLIGHTLINE= GROUND= paint.py   (needs numpy, shapely, mapbox_earcut)"""
import collections, gzip, json, os, sys
import numpy as np, shapely
from mapbox_earcut import triangulate_float64 as earcut
from concurrent.futures import ProcessPoolExecutor
from ground import AREA, ATL, DATA, LEVEL, WORLD, ours, pieces
TILE, FINE = 256, 32
COLOURS = ['paint_black', 'paint_red', 'paint_white', 'paint_yellow', 'paint_blue', 'ground_road'][:4 if ATL else 6]  # painted in this order, but for the service roads' own surface, which lies under it all

def shapes(name):
    out = []
    for m, at, _, ix, _ in pieces('pavement' if name == 'ground_road' else 'markings'):
        if m == name: t = at[ix]; out.append(shapely.polygons(np.concatenate([t, t[:, :1]], 1)))
    g = np.concatenate(out); g = g[shapely.area(g) > 1e-4]; b = shapely.bounds(g); cell = np.floor((b[:, :2] + b[:, 2:]) / 2 / TILE).astype(int); parts = []
    for c in np.unique(cell, axis=0): parts += [(tuple(c), p) for p in shapely.get_parts(shapely.simplify(shapely.union_all(g[(cell == c).all(1)], grid_size=.004).buffer(0), .15 if name == 'ground_road' else .03)) if p.area > .03 and p.area / p.length > .02]
    return name, parts

def cuts(p):
    """Can ear clipping fill it, once its corners sit on the grid?"""
    r = [np.array(x.coords[:-1]) for x in (p.exterior, *p.interiors)]; v = np.concatenate(r); v = v - v[0]; t = earcut(v, np.cumsum([len(x) for x in r]).astype(np.uint32)).reshape(-1, 3); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    return abs(np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2 - p.area) < .01 + .005 * p.area

def fit(p):
    """Its pieces on the grid the file keeps, each one that ear clipping can fill."""
    out = []
    for q in shapely.get_parts(shapely.set_precision(p, 1 / FINE)):
        if q.geom_type != 'Polygon' or q.area < .003: continue
        if cuts(q): out.append(q); continue
        for w in whole(q) if q.interiors else halves(q):
            for g in shapely.get_parts(shapely.set_precision(w, 1 / FINE)):
                if g.geom_type == 'Polygon' and g.area > .003: out += [g] if cuts(g) else fit(g) if g.area < .9 * p.area else [g]
    return out

def halves(q):
    x0, z0, x1, z1 = q.bounds; a, b = ((x0, z0, (x0 + x1) / 2, z1), ((x0 + x1) / 2, z0, x1, z1)) if x1 - x0 > z1 - z0 else ((x0, z0, x1, (z0 + z1) / 2), (x0, (z0 + z1) / 2, x1, z1)); return [q.intersection(shapely.box(*a)), q.intersection(shapely.box(*b))]

def whole(p):
    """Cut across every hole, so that each piece is one plain ring: ear clipping loses its way among touching holes."""
    todo, out = [p], []
    while todo:
        q = todo.pop()
        if q.geom_type != 'Polygon': todo += [g for g in shapely.get_parts(q) if g.geom_type in ('Polygon', 'MultiPolygon', 'GeometryCollection')]; continue
        if not q.interiors: out.append(q); continue
        x0, z0, x1, z1 = q.bounds; h = q.interiors[0].bounds; side = x1 - x0 > z1 - z0; m = (h[0] + h[2]) / 2 if side else (h[1] + h[3]) / 2
        todo += [q.intersection(shapely.box(x0 - 1, z0 - 1, m, z1 + 1) if side else shapely.box(x0 - 1, z0 - 1, x1 + 1, m)), q.intersection(shapely.box(m, z0 - 1, x1 + 1, z1 + 1) if side else shapely.box(x0 - 1, m, x1 + 1, z1 + 1))]
    return [q for q in out if q.area > .002]

def lead():
    """The survey has no line of its own for the end of G6's lead-in: ours runs from where it leaves off to the stand."""
    a, b = ours([[-1460.8, 23.6], [-1457.1, 21.6]]); g = json.load(open(DATA + '/network.json'))['stands']['G6']; stop, d = np.array(g['stop']), np.array([np.cos(g['heading']), np.sin(g['heading'])])
    u = (a - b) / np.linalg.norm(a - b); k = np.linalg.solve(np.stack([u, d], 1), stop - a); corner = a + u * k[0]; n = min(k[0], 9); t = np.linspace(0, 1, 12)[:, None]
    bend = (1 - t) ** 2 * (corner - u * n) + 2 * t * (1 - t) * corner + t ** 2 * (corner + d * n); return shapely.linestrings(np.concatenate([[a], bend, [stop]])), shapely.linestrings(ours([[-1460.8, 23.6], [-1466.3, 26.2], [-1491.9, 75.0]]))

def missed_hold(parts, name):
    """The hold line east of the round island by 26R: the survey made a stray stroke and a red square of it. The photograph shows the one on the west side, mirrored about the island."""
    bar = shapely.LineString([(1443, -103.1), (1481, -79.4)]).buffer(2.4, cap_style='flat'); stray = shapely.box(1512, -97.5, 1530, -76); flip = lambda g: shapely.transform(g, lambda v: v * [-1, 1] + [2 * 1496.6, 0])
    left = [(c, p) for c, p in parts if not (stray.contains(p) and name in ('paint_yellow', 'paint_red'))]; print(name, len(parts) - len(left), 'strays')
    if name == 'paint_red': return left
    whole = lambda g: [q for q in shapely.get_parts(g) if q.geom_type == 'Polygon' and q.area > .03]
    # the two meet in a point: neither goes on past the other
    east = shapely.LineString([(1530, -106.3), (1543.2, -98)]).buffer(2.6, cap_style='flat').intersection(shapely.box(1500, -120, 1543.2, -80)); left = [(c, q) for c, p in left for q in (whole(p.difference(east)) if p.intersects(east) else [p])]
    new = [g for _, p in parts if p.intersects(bar) for g in whole(flip(p.intersection(bar)).intersection(shapely.box(1500, -120, 1543.2, -70)))]
    return left + [(tuple(np.floor(np.array(g.centroid.coords[0]) / TILE).astype(int)), g) for g in new]

def along_grass(parts, black):
    """Atlanta's survey took the edge of the grass for a painted line in places. The real ones along a taxiway lie where its shoulder begins, some ten metres from the grass."""
    from PIL import Image, ImageDraw
    from scipy import ndimage as nd
    x0, z0, x1, z1 = AREA; im = Image.new('1', ((x1 - x0) * 2, (z1 - z0) * 2)); d = ImageDraw.Draw(im); tall = np.array(Image.open(DATA + '/tall.png')) > 0
    for m, at, _, ix, _ in pieces('pavement'):
        if m in ('asphalt_taxiway', 'asphalt_apron', 'concrete_apron', 'asphalt_runway'):
            for q in ((at[ix] - [x0, z0]) * 2).reshape(-1, 6).tolist(): d.polygon(q, fill=1)
    turf = ~np.array(im); turf[:tall.shape[0] * 2, :tall.shape[1] * 2] &= ~nd.binary_dilation(tall, iterations=4).repeat(2, 0).repeat(2, 1)[:turf.shape[0], :turf.shape[1]]; turf = nd.binary_opening(turf, iterations=3)
    near = nd.binary_dilation(turf, iterations=4) & nd.binary_dilation(~turf, iterations=4); edged = shapely.STRtree(black)
    def wrong(p):
        i = ((np.array(p.exterior.segmentize(1).coords) - [x0, z0]) * 2).astype(int).clip(0, [im.width - 1, im.height - 1]); return near[i[:, 1], i[:, 0]].mean() > .6 and not len(edged.query(p, predicate='dwithin', distance=.1))
    left = [(c, p) for c, p in parts if not wrong(p)]; print(len(parts) - len(left), 'yellow lines along the grass left out'); return left

def streets():
    """The roads and car parks the survey has, one flat shape each."""
    return shapely.STRtree(np.concatenate([shapely.polygons(np.concatenate([at[ix], at[ix][:, :1]], 1)) for m, at, _, ix, _ in pieces('pavement') if m in ('ground_street', 'ground_lot')]))

def own():
    """Roads, and rows of parked cars, that the game draws with lines of its own; and all beyond the level ground."""
    w = WORLD + '/'; roads = [shapely.LineString(np.array(r['p'], float).reshape(-1, 3)[:, :2]).buffer(r['n'] * (1.75 if r['one'] else 3.5) + 1.6, cap_style='flat') for r in json.load(open(w + 'roads.json'))]
    lots = [shapely.Polygon(np.array(l['p'], float).reshape(-1, 2)).buffer(1) for l in json.load(open(w + 'lots.json'))['lots']]
    return shapely.STRtree([g for g in roads + lots if not g.is_empty]), shapely.box(*LEVEL)

def open_streets(roads):
    """Side streets the survey has in full are left to it: only what lies beyond stays in streets.json."""
    f = WORLD + '/streets.json'; out = []; here = shapely.union_all(roads.geometries, grid_size=.01).buffer(7).intersection(shapely.box(*LEVEL)); shapely.prepare(here)
    for l in json.load(open(f)):
        g = shapely.LineString(np.array(l, float).reshape(-1, 2) / 10)
        for q in shapely.get_parts(g.difference(here)) if here.intersects(g) else [g]:
            if q.length > (14 if here.intersects(g) else 0): out.append([round(v * 10) for c in q.coords for v in c])
    json.dump(out, open(f, 'w'), separators=(',', ':')); print(len(out), 'side streets left')

if __name__ == '__main__':
    has, level = own(); town = shapely.STRtree([])
    if not ATL: path, theirs = lead(); town = streets(); open_streets(town)
    tiles = collections.defaultdict(list); count = collections.Counter()
    with ProcessPoolExecutor(4) as pool:
        for name, parts in pool.map(shapes, COLOURS):
            if ATL: parts = [(c, p) for c, p in parts if p.intersects(level)]
            elif name in ('paint_yellow', 'paint_black'):
                gone, new = theirs.buffer(.45), path.buffer(.075 if name == 'paint_yellow' else .15, cap_style='flat'); near = lambda p: p.intersects(gone)
                parts = [(c, q) for c, p in parts for q in (shapely.get_parts(p.difference(gone)) if near(p) else [p]) if q.area > .03] + [(tuple(np.floor(np.array(new.centroid.coords[0]) / TILE).astype(int)), new)]
            if ATL and name != 'paint_white': parts = missed_hold(parts, name)
            if name == 'paint_black': black = [p for _, p in parts]
            if ATL and name == 'paint_yellow': parts = along_grass(parts, black)
            mid = shapely.points([p.representative_point().coords[0] for _, p in parts]); out = np.zeros(len(parts), bool); out[town.query(mid, predicate='within')[0]] = True; ours_ = np.zeros(len(parts), bool); ours_[has.query(mid, predicate='within')[0]] = True; out &= ours_ | ~shapely.within(mid, level)
            for (c, p), gone in zip(parts, out):
                x, z = p.representative_point().coords[0]
                if gone and not (name not in ('paint_white', 'ground_road') and p.area > 40): count['landside ' + name] += 1; continue
                tiles[c] += [(COLOURS.index(name), q) for q in fit(p)]; count[name] += 1
    def packed(v):  # small steps either way become small numbers, and the bytes that hardly change sit together
        d = np.diff(np.asarray(v, int), prepend=0); z = np.where(d < 0, -2 * d - 1, 2 * d); assert z.max(initial=0) < 65536; z = z.astype(np.uint16); return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
    def rings(list_, cx, cz):
        kind, size, at = [], [], []
        for k, p in list_:
            for hole, r in enumerate((p.exterior, *p.interiors)):
                q = np.round((np.array(r.coords[:-1]) - [cx, cz]) * FINE).astype(int)
                kind.append(k + 128 * bool(hole)); size.append(len(q)); at.append(q)
        q = np.concatenate(at) if at else np.zeros((0, 2), int); assert len(q) < 65536 and np.abs(q).max(initial=0) < 32768; return kind, size, q
    def afar(list_):  # outlines and small marks fade from sight first; bends need fewer corners
        out = []
        for k, p in list_:
            if k in (0, 5) or p.area < .6 or p.area / (p.length / 2) < .1: continue
            q = p.simplify(.12); out += [(k, r) for w in shapely.get_parts(q if q.is_valid and q.area > .8 * p.area else p) for r in fit(w)]
        return out
    def kept(close, far):
        """Every ring drawn from afar is one drawn close up with some of its corners left out: which one, and which corners."""
        def split(h): return np.split(h[2], np.cumsum(h[1])[:-1]) if h[1] else []
        near, where = [list(map(tuple, r.tolist())) for r in split(close)], collections.defaultdict(list); keep, bits, last = [0] * len(near), {}, -1
        for j, r in enumerate(near):
            for p in set(r): where[p].append(j)
        for k, r in zip(far[0], split(far)):
            r = list(map(tuple, r.tolist())); found = None
            for j in where[r[0]]:
                q = near[j]
                if j <= last or close[0][j] != k or len(q) < len(r): continue
                at, on = q.index(r[0]), {q.index(r[0])}; step = 0; ok = True
                for p in r[1:]:
                    step += 1
                    while step < len(q) and q[(at + step) % len(q)] != p: step += 1
                    if step >= len(q): ok = False; break
                    on.add((at + step) % len(q))
                if ok: found = j; break
            assert found is not None, 'a shape from afar that is none of those close up'
            last = found; whole = len(on) == len(near[found]); keep[found] = 1 if whole else 2
            if not whole: bits[found] = [i in on for i in range(len(near[found]))]
        return keep, [b for j in sorted(bits) for b in bits[j]]
    order = lambda a: (a[0], int(a[1].bounds[0] // 16), a[1].bounds[1])
    heads, kinds, sizes, xs, zs, stay, n = b'', [], [], [], [], [], np.zeros(4, int)
    for (i, j), list_ in sorted(tiles.items()):
        cx, cz = i * TILE + TILE // 2, j * TILE + TILE // 2; list_ = sorted(list_, key=order); heads += np.int32([cx, cz]).tobytes()
        close, far = rings(list_, cx, cz), rings(afar(list_), cx, cz); keep, bits = kept(close, far); k, size, q = close; stay += bits
        heads += np.uint32([len(k), len(q)]).tobytes(); kinds += [a + 32 * b for a, b in zip(k, keep)]; sizes += size; xs.append(q[:, 0]); zs.append(q[:, 1]); n += [len(k), len(q), len(far[0]), len(far[2])]
    raw = np.uint32(len(tiles)).tobytes() + heads + np.uint8(kinds).tobytes() + (b'\0' if len(kinds) % 2 else b'') + np.uint16(sizes).tobytes() + packed(np.concatenate(xs)) + packed(np.concatenate(zs)) + np.packbits(np.array(stay, bool), bitorder='little').tobytes()
    out = gzip.compress(raw, 9, mtime=0); open(WORLD + '/paint.bin', 'wb').write(out)
    print(dict(count)); print(len(tiles), 'tiles; close', n[0], 'rings', n[1], 'corners; afar', n[2], n[3], ';', len(raw) // 1000, 'KB raw', len(out) // 1000, 'KB')
    import small_paint; small_paint.main()
