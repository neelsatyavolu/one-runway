"""Puts every wheel of the plane models on the ground:  python3 tools/stand_wheels.py public/models/*.flam   (numpy)
The models came with their gear as it hangs in flight: nose wheels clear of the ground, and the four-wheel trucks of the 787
and A350 tilted. Trucks are turned level, wheels moved down, and the legs above them stretched to match; the airframe stays as it was.
Run it once after import_fleet.py; a model that already stands is left alone. tools/wheels.mjs checks the result."""
import gzip, json, struct, sys
import numpy as np
GEAR = (8, 9, 16)  # the zones that fold away (planeMaterial.ts)

def pieces(n, tri):
    root = np.arange(n)
    while True:
        low = root[tri].min(1); new = root.copy()
        for k in range(3): np.minimum.at(new, tri[:, k], low)
        new = new[new]
        if (new == root).all(): return root
        root = new

def lower(p, at, by, top):
    """Down by this much up to `top`, less and less above it, nothing at the top of the leg."""
    y = p[at, 1]; high = max(y.max(), top + 0.3); p[at, 1] = y - by * np.clip((high - y) / (high - top), 0, 1)

def stand(p, nrm, zone, tri):
    did = []; gear = np.isin(zone, GEAR); weld = {}; same = np.array([weld.setdefault(tuple(q), i) for i, q in enumerate(np.round(p, 3))])
    part = pieces(len(p), same[tri])[same]; z = p[:, 2]; wheels = []
    for r in np.unique(part[gear]):
        at = np.flatnonzero((part == r) & gear); a, b = p[at].min(0), p[at].max(0); high, long = b[1] - a[1], b[2] - a[2]
        if a[1] < 0.8 and 0.3 < high < 1.6 and abs(high - long) < 0.14 * high: wheels.append((*((a + b) / 2), high / 2))
    if not wheels: return did
    wheels = np.array(wheels); front = wheels[:, 2].min(); nose = (abs(wheels[:, 0]) < 1.2) & (wheels[:, 2] < front + 1.5); split = (front + wheels[~nose, 2].min()) / 2 if (~nose).any() else front + 3
    for side in (-1, 1):
        own = wheels[(np.sign(wheels[:, 0]) == side) & (wheels[:, 2] > split)]; at = np.flatnonzero(gear & (np.sign(p[:, 0]) == side) & (z > split))
        if not len(own) or not len(at): continue
        turn = np.arctan(np.polyfit(own[:, 2], own[:, 1], 1)[0]) if np.ptp(own[:, 2]) > 0.8 else 0
        if abs(turn) > 0.08:
            mid = (own[:, 2].min() + own[:, 2].max()) / 2, own[:, 1].mean(); top = own[:, 1].max() + own[:, 3].max(); c, s = np.cos(turn), np.sin(turn)
            reach = np.abs(own[:, 2] - mid[0]).max() + own[:, 3].max() + 0.1; low = at[(p[at, 1] <= top) & (abs(z[at] - mid[0]) < reach)]; rest = np.setdiff1d(at, low)
            dz, dy = p[low, 2] - mid[0], p[low, 1] - mid[1]; p[low, 2] = mid[0] + c * dz + s * dy; p[low, 1] = mid[1] - s * dz + c * dy; nz, ny = nrm[low, 2].copy(), nrm[low, 1].copy(); nrm[low, 2] = c * nz + s * ny; nrm[low, 1] = -s * nz + c * ny
            down = p[low, 1].min(); p[low, 1] -= down; y = p[rest, 1]; high = max(y.max(), top + 0.3) if len(rest) else top + 0.3; p[rest, 1] = y - down * np.clip((high - y) / (high - mid[1]), 0, 1); did.append(f'truck {np.degrees(turn):.0f} deg, {down * 100:.0f} cm')
    at = np.flatnonzero(gear & (z < split) & (abs(p[:, 0]) < 1.5))
    if nose.any() and len(at) and p[at, 1].min() > 0.02: by = p[at, 1].min(); w = wheels[nose]; lower(p, at, by, (w[:, 1] + w[:, 3]).max()); did.append(f'nose {by * 100:.0f} cm')
    return did

for path in sys.argv[1:]:
    b = bytearray(gzip.decompress(open(path, 'rb').read())); size = struct.unpack_from('<I', b, 4)[0]; head = json.loads(b[8:8 + size]); start = 8 + size; note = []
    for l in head['levels']:
        n, at = l['vertices'], start + l['offset']; raw = np.frombuffer(b, '<i2', n * 4, at).reshape(-1, 4).copy(); nb = np.frombuffer(b, 'i1', n * 4, at + n * 8).reshape(-1, 4).copy()
        tri = np.frombuffer(b, '<u4' if n > 65535 else '<u2', l['indices'], at + n * 16).reshape(-1, 3).astype(int); p, nrm = raw[:, :3] * head['scale'], nb[:, :3].astype(float); did = stand(p, nrm, nb[:, 3].view('u1'), tri)
        if did: raw[:, :3] = np.round(p / head['scale']); nb[:, :3] = np.clip(np.round(nrm), -127, 127); b[at:at + n * 8] = raw.astype('<i2').tobytes(); b[at + n * 8:at + n * 12] = nb.tobytes(); note.append(l['name'] + ': ' + ', '.join(did))
    if note: open(path, 'wb').write(gzip.compress(bytes(b), 9, mtime=0))
    print(path.split('/')[-1], '; '.join(note) or 'stands')
