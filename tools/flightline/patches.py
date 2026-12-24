"""data/ksfo/patches.png: how light each patch of San Francisco's asphalt is, measured in the public aerial photograph: 100 is plain, 0 unknown, 2 m a pixel.
A wide median takes out planes, cars and painted lines and leaves the joints between old and new paving sharp. Only lightness is kept, no picture.
Usage: AIRPORT=ksfo patches.py <folder of downloaded pictures>   (before surfaces.py)"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(os.path.dirname(HERE)); sys.path[:0] = [os.path.dirname(HERE)]
source = open(os.path.dirname(HERE) + '/build_scene.py').read(); exec(source[:source.index('step = sys.argv[2:]')].replace('os.path.abspath(__file__)', repr(os.path.dirname(HERE) + '/build_scene.py')))
X, Z, WIDE, DEEP, HAZE, ACROSS = -340, -1120, 4060, 3040, .15, 7
big, left, top, res = mosaic('near', 'rgb', 3); gx, gz = np.meshgrid(np.arange(WIDE) + X + .5, np.arange(DEEP) + Z + .5); mx, my, *_ = merc(gx, gz)
rgb = np.stack([nd.map_coordinates(big[..., k], [(top - my) / res - .5, (mx - left) / res - .5], order=1, mode='nearest') for k in range(3)], -1).astype(np.float32); light = (rgb.mean(-1) / 255) ** 2.2 - HAZE
field = np.array(Image.open(GAME + '/public/world-sfo/field.webp').convert('RGB')).astype(int).repeat(2, 0).repeat(2, 1); tar = (field[..., 0] > 128) & (field[..., 1] < 128) & (field[..., 2] < 128)
plain = float(np.median(light[tar])); v = np.clip(light / plain, .02, 2)
gone = ~tar; _, (iz, ix) = nd.distance_transform_edt(gone, return_indices=True); v = v[iz, ix]  # what lies beside the asphalt has no say in it
disc = np.hypot(*np.mgrid[-ACROSS // 2 + 1:ACROSS // 2 + 1, -ACROSS // 2 + 1:ACROSS // 2 + 1]) <= ACROSS / 2
for _ in range(2): v = nd.median_filter(v, footprint=disc)
# the median rounds a joint off over some metres: every point near one goes to the side it is nearer to, and gentle shading stays
near = np.hypot(*np.mgrid[-2:3, -2:3]) <= 2.3; v = v * 100
for _ in range(3):
    low, high = nd.minimum_filter(v, footprint=near), nd.maximum_filter(v, footprint=near); v = v + (np.where(v - low < high - v, low, high) - v) * np.clip((high - low - 9) / 8, 0, 1)
v = nd.median_filter(v, footprint=near) / 100
v = np.mean([v[a::2, b::2] for a in (0, 1) for b in (0, 1)], 0)  # the mean keeps a slanting joint straight
out = np.clip((v * 100 / 5).round() * 5, 5, 200); out[~nd.binary_dilation(tar[::2, ::2], iterations=3)] = 0
Image.fromarray(out.astype(np.uint8)).save(GAME + '/data/ksfo/patches.png', optimize=True); print('plain', round(plain, 3), 'spread', np.percentile(v[tar[::2, ::2]], [5, 25, 50, 75, 95]).round(2), os.path.getsize(GAME + '/data/ksfo/patches.png') // 1000, 'KB')
