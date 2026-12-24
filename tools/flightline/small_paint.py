"""public/world-sfo/paint.small.bin: the painted lines as they are drawn from afar, and the service roads: all the opening view shows. The game starts on it and fetches paint.bin once it is open.
Same layout as paint.bin (see paint.py, which runs this at its end)."""
import gzip, os
import numpy as np
WORLD = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/public/world-sfo/'; ROAD = 5

def main():
    raw = gzip.open(WORLD + 'paint.bin').read(); n = int(np.frombuffer(raw, '<u4', 1)[0]); heads = np.frombuffer(raw, '<i4', n * 4, 4).reshape(n, 4); rings, total = heads[:, 2].sum(), heads[:, 3].sum(); o = 4 + n * 16
    kind = np.frombuffer(raw, 'u1', rings, o); o += rings + rings % 2; size = np.frombuffer(raw, '<u2', rings, o); o += rings * 2; at = []
    for _ in range(2):
        z = np.frombuffer(raw, 'u1', total, o).astype(int) | np.frombuffer(raw, 'u1', total, o + total).astype(int) << 8; o += total * 2; at.append(np.cumsum(np.where(z & 1, -(z + 1) // 2, z // 2)))
    keep, ring, tile = kind >> 5 & 3, np.repeat(np.arange(rings), size), np.repeat(np.arange(n), heads[:, 2]); road = (kind & 31) == ROAD
    stays = (road | (keep == 1))[ring]; part = keep[ring] == 2; stays[part] = np.unpackbits(np.frombuffer(raw, 'u1', -1, o), bitorder='little')[:part.sum()].astype(bool)
    left = road | (keep > 0); corners = np.bincount(ring[stays], minlength=rings); assert (corners[left] > 2).all()
    def packed(v): d = np.diff(v, prepend=0); z = np.where(d < 0, -2 * d - 1, 2 * d); assert z.max() < 65536; z = z.astype('<u2'); return (z & 255).astype('u1').tobytes() + (z >> 8).astype('u1').tobytes()
    head = heads.copy(); head[:, 2], head[:, 3] = np.bincount(tile[left], minlength=n), np.bincount(tile, np.where(left, corners, 0), n).astype(int)
    k = np.where(road, kind, kind & 159 | 32)[left].astype('u1')
    out = gzip.compress(raw[:4] + head.astype('<i4').tobytes() + k.tobytes() + b'\0' * (len(k) % 2) + corners[left].astype('<u2').tobytes() + packed(at[0][stays]) + packed(at[1][stays]), 9, mtime=0)
    open(WORLD + 'paint.small.bin', 'wb').write(out); print(left.sum(), 'of', rings, 'rings', stays.sum(), 'of', total, 'corners', len(out) // 1000, 'KB')

if __name__ == '__main__': main()
