"""Marks the marsh ponds between the freeway and the railway as water in public/world-sfo/mask.webp, where the public photograph's near-infrared is black. Run it after lakes.py.
Usage: AIRPORT=ksfo ponds.py <folder of downloaded pictures>"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.dirname(HERE)]
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('# ---- water')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
M, FINE = 8, 8; mask = np.array(Image.open(WORLD + '/mask.webp').convert('RGB')); high, wide = mask.shape[:2]; a = AREAS['mid']
assert (a['x1'] - a['x0']) / wide == M, 'mask.webp is not 8 m a pixel'
# whole pixels of the mask round the marsh
i0, j0 = int((-400 - a['x0']) // M), int((900 - a['z0']) // M); w, h = 1100 // M, 960 // M; box = dict(x0=a['x0'] + i0 * M, z0=a['z0'] + j0 * M); box.update(x1=box['x0'] + w * M, z1=box['z0'] + h * M)
X, Z = grid(box, M / FINE); mx, my, _, _ = merc(X, Z)
def look(kind, bands):
    big, x0, y1, res = mosaic('near', kind, bands); at = [(y1 - my) / res - .5, (mx - x0) / res - .5]
    return np.stack([nd.map_coordinates(big[..., k], at, order=1, mode='nearest') for k in range(bands)], -1).astype(float)
wet = nd.binary_opening((nd.gaussian_filter(look('nir', 1)[..., 0], 1.2) < 72) & (look('rgb', 3).mean(-1) < 97), iterations=2)
lab, n = nd.label(wet); wet &= np.bincount(lab.ravel())[lab] > 150; away = nd.distance_transform_edt(wet) - nd.distance_transform_edt(~wet)
away = away.reshape(h, FINE, w, FINE).mean((1, 3)) * M / FINE; part = mask[j0:j0 + h, i0:i0 + w, 0]
mask[j0:j0 + h, i0:i0 + w, 0] = np.maximum(part, np.clip(np.round(128 + away * 255 / 127), 0, 255).astype(np.uint8)); Image.fromarray(mask).save(WORLD + '/mask.webp', lossless=True, quality=100, method=6)
print(int(wet.sum() * (M / FINE) ** 2), 'm2 of ponds,', os.path.getsize(WORLD + '/mask.webp') // 1000, 'KB')
