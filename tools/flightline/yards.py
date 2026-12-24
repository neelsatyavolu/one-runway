"""What stands about in San Francisco's yards: containers, trailers and carts, each where the public aerial photograph shows something bright that is no building, car park or taxi lane.
Writes the 'stores' of public/world-sfo/things.json: x, z, heading in hundredths, 0 for a container or 1 for a road trailer, and its colour.
Usage: AIRPORT=ksfo FLIGHTLINE= GROUND= yards.py <folder of downloaded pictures>   (after structures.py, which writes data/ksfo/tall.png, and build_lots.py)"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from ground import DATA, GAME, pieces
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
X0, Z0, W, H = -340, -1120, 4060, 3040; WORLD = GAME + '/public/world-sfo'
box_ = dict(AREAS['near']); box_.update(x0=X0, z0=Z0, x1=X0 + W, z1=Z0 + H); X, Z = grid(box_, 1.0); mx, my, _, _ = merc(X, Z); big, x0, y1, res = mosaic('near', 'rgb', 3)
at = [(y1 - my) / res - .5, (mx - x0) / res - .5]; rgb = np.stack([nd.map_coordinates(big[..., k], at, order=1, mode='nearest') for k in range(3)], -1).astype(float); light = rgb.mean(-1)
# where to look: the cargo yards west of the terminals and round the big hangar in the north
YARDS = [[(-335, 640), (-200, 600), (0, 400), (30, 395), (400, 395), (415, 480), (400, 900), (200, 850), (130, 880), (145, 1010), (260, 1130), (330, 1200), (400, 1225), (440, 1205), (505, 1290), (440, 1320), (350, 1400), (190, 1230), (-60, 960), (-335, 700)],
         [(1195, -700), (1390, -700), (1390, -575), (1330, -575), (1195, -650)], [(1335, -405), (1530, -405), (1530, -345), (1335, -345)], [(1590, -335), (1670, -335), (1670, -215), (1590, -215)], [(20, -400), (230, -300), (300, -285), (300, -215), (60, -215), (20, -300)]]
look = Image.new('1', (W, H), 0); d = ImageDraw.Draw(look); off = Image.new('1', (W, H), 0); no = ImageDraw.Draw(off)
for y in YARDS: d.polygon([(x - X0, z - Z0) for x, z in y], fill=1)
net = json.load(open(DATA + '/network.json')); N = net['nodes']
for e in net['edges']: no.line([(x - X0, z - Z0) for x, z in [N[e['a']], *e['bends'], N[e['b']]]], fill=1, width=int(e.get('span') or 40) + 16)
for l in json.load(open(WORLD + '/lots.json'))['lots']: no.polygon([(x - X0, z - Z0) for x, z in zip(l['p'][::2], l['p'][1::2])], fill=1)
for r in json.load(open(WORLD + '/roads.json')): no.line([(x - X0, z - Z0) for x, z in zip(r['p'][::3], r['p'][1::3])], fill=1, width=int(r['n'] * 4 + 5))
for b in json.load(open(WORLD + '/things.json'))['buildings']: no.polygon([(x - X0, z - Z0) for x, z in zip(b['p'][::2], b['p'][1::2])], fill=1)
for folder, names in (('pavement', ('ground_road', 'ground_street')), ('markings', ('paint_white', 'paint_yellow'))):  # lines on a road are bright as well
    for m, at_, y, ix, c in pieces(folder):
        if m in names:
            for t in (at_[ix] - [X0, Z0]).reshape(-1, 6).tolist(): no.polygon(t, fill=1)
no.polygon([(x - X0, z - Z0) for x, z in [(-85, 585), (-15, 515), (45, 530), (130, 640), (45, 745), (-60, 655)]], fill=1)  # a shed in the picture, gone since
roofs = np.array(Image.open(DATA + '/tall.png'))[Z0 + 1500:Z0 + 1500 + H, X0 + 1500:X0 + 1500 + W]; paved = np.array(Image.open(WORLD + '/field.webp'))[..., 0].repeat(2, 0).repeat(2, 1) > 128
free = np.array(look) & ~nd.binary_dilation(np.array(off) | roofs, iterations=4) & paved
stand = nd.gaussian_filter(light, .7) - nd.median_filter(light, 13); lab, n = nd.label((stand > 13) & free); out = []; rng = np.random.default_rng(4)
for k, s in enumerate(nd.find_objects(lab), 1):
    j, i = np.nonzero(lab[s] == k); size = len(i)
    if size < 4 or size > 420: continue
    p = np.stack([i, j], 1).astype(float); c = p.mean(0); u, w, v = np.linalg.svd(p - c, full_matrices=False) if size > 2 else (0, [1, 1], [[1, 0]]); long, thin = (np.array(w) / np.sqrt(size) * 3.46 + 1)[:2]; turn = np.arctan2(v[0][1], v[0][0])
    col = [int(q) for q in np.clip((rgb[s][j, i].mean(0) - 60) * 1.25, 30, 255)]
    if 10 < long < 19 and thin < 5: out.append((c + [s[1].start, s[0].start], turn, 1, col)); continue
    ax, sd = np.array([np.cos(turn), np.sin(turn)]), np.array([-np.sin(turn), np.cos(turn)])  # a patch of them, packed in rows along its longer side
    for a in np.arange(-long / 2 + 1.7, long / 2, 3.6):
        for b in np.arange(-thin / 2 + 1.3, max(thin / 2, -thin / 2 + 1.4), 3.0):
            q = c + ax * a + sd * b; x, z = int(q[0]) + s[1].start, int(q[1]) + s[0].start
            if 0 <= x < W and 0 <= z < H and free[z, x] and (lab[max(0, z - 1):z + 2, max(0, x - 1):x + 2] == k).any(): out.append((q + [s[1].start, s[0].start], turn, 0, col))
at2 = np.array([o[0] for o in out]); from scipy.spatial import cKDTree; crowd = [len(v) for v in cKDTree(at2).query_ball_point(at2, 14)]; out = [o for o, n in zip(out, crowd) if n > 3 or o[2]]
stores = [v for (q, t, k, c) in out for v in (round(q[0] + X0, 1), round(q[1] + Z0, 1), round(t * 100), k, c[0] << 16 | c[1] << 8 | c[2])]
f = WORLD + '/things.json'; things = json.load(open(f)); things['stores'] = stores; json.dump(things, open(f, 'w'), separators=(',', ':')); print(len(out), 'in the yards,', sum(o[2] for o in out), 'trailers')
if len(sys.argv) > 2:
    im = Image.fromarray(np.clip((rgb - 70) * 1.6, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for q, t, k, c in out: d.point(tuple(q), fill='red') if not k else d.line((q[0] - 6 * np.cos(t), q[1] - 6 * np.sin(t), q[0] + 6 * np.cos(t), q[1] + 6 * np.sin(t)), fill='yellow')
    im.save(sys.argv[2])
