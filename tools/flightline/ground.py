"""Reads the finished ground of the Flightline model of San Francisco (glTF meshes in its own frame) into this game's frame.
FLIGHTLINE=<checkout> GROUND=<unpacked airports/sfo/ground-*.zip>"""
import glob, json, os, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(os.path.dirname(HERE)); DATA = GAME + '/data/ksfo'
FLIGHTLINE = os.environ.get('FLIGHTLINE', os.path.expanduser('~/Documents/GitHub/flightline')); GROUND = os.environ.get('GROUND', '')
# from its metres east and south to ours along runway 10L/28R: a turn and a shift, fitted to the runway ends both have
TURN = np.array([[0.887640190240544, 0.46053761265474374], [-0.46053761265474374, 0.887640190240544]]); SHIFT = np.array([1938.6354984205736, 199.2608589262943])
KINDS = {5120: '<i1', 5121: '<u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def ours(p): return np.asarray(p, float)[..., :2] @ TURN.T + SHIFT

def pieces(sub):
    """Every mesh of a folder: material, corners (n, 2) in our frame, height (n,), triangles (m, 3), colours or None."""
    for path in sorted(glob.glob(f'{GROUND}/{sub}/*.glb')):
        raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); body = raw[28 + n:]
        def read(i):
            a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; dt = np.dtype(KINDS[a['componentType']]); k = WIDE[a['type']]; size = dt.itemsize * k; step = v.get('byteStride') or size
            flat = np.frombuffer(body, 'u1', count=step * (a['count'] - 1) + size, offset=v.get('byteOffset', 0) + a.get('byteOffset', 0))
            out = np.lib.stride_tricks.as_strided(flat, (a['count'], size), (step, 1)).copy().view(dt).reshape(a['count'], k)
            return out / np.iinfo(dt).max if a.get('normalized') else out
        for node in doc.get('nodes', []):
            for p in doc['meshes'][node['mesh']]['primitives'] if 'mesh' in node else []:
                at = read(p['attributes']['POSITION']).astype(float) * np.array(node.get('scale', [1, 1, 1])) + np.array(node.get('translation', [0, 0, 0]))
                ix = read(p['indices']).ravel().reshape(-1, 3) if 'indices' in p else np.arange(len(at)).reshape(-1, 3)
                yield doc['materials'][p['material']]['name'], ours(at[:, [0, 2]]), at[:, 1], ix.astype(int), read(p['attributes']['COLOR_0']) if 'COLOR_0' in p['attributes'] else None
