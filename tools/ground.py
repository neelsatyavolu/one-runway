"""How far each building's own ground level is from the land that is drawn. Usage: ground.py (numpy)"""
import json, os, struct
import numpy as np
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'world')
b = open(f'{W}/land.bin', 'rb').read(); nx, nz = struct.unpack('<ii', b[:8]); xs = np.frombuffer(b, '<f4', nx, 8); zs = np.frombuffer(b, '<f4', nz, 8 + nx * 4); hs = np.frombuffer(b, '<i2', nx * nz, 8 + (nx + nz) * 4).reshape(nz, nx) / 10
def H(x, z):
    i = min(max(np.searchsorted(xs, x) - 1, 0), nx - 2); j = min(max(np.searchsorted(zs, z) - 1, 0), nz - 2); u = (x - xs[i]) / (xs[i + 1] - xs[i]); v = (z - zs[j]) / (zs[j + 1] - zs[j])
    return (hs[j, i] * (1 - u) + hs[j, i + 1] * u) * (1 - v) + (hs[j + 1, i] * (1 - u) + hs[j + 1, i + 1] * u) * v
D = []
for k in json.load(open(f'{W}/things.json'))['buildings']:
    p = k['p']; g = [H(p[q], p[q + 1]) for q in range(0, len(p), 2)]; D.append((k['y'] - min(g), k['y'] - max(g), k['h'], p[0], p[1], k['y']))
D = np.array(D); q = [1, 10, 50, 90, 99]
print('grid', nx, nz, 'base above lowest ground', np.percentile(D[:, 0], q).round(1), 'above highest', np.percentile(D[:, 1], q).round(1), 'over 4 m:', (D[:, 0] > 4).sum(), 'of', len(D))
i = np.searchsorted(xs, 2990); j = np.searchsorted(zs, -500); print(xs[i - 2:i + 3], zs[j - 2:j + 3]); print(hs[j - 2:j + 3, i - 2:i + 3])
print(D[(abs(D[:, 3] - 3000) < 100) & (abs(D[:, 4] + 500) < 60)][:10].round(1))
