"""Marks San Andreas Lake, in the hills west of San Francisco's airport, as water in public/world-sfo/mask.webp: the picture shows it half white with glare. Run it after shore.py.
Usage: lakes.py [debug.png]   (numpy, scipy, Pillow)"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
WORLD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'world-sfo'); M, FINE = 8, 4
# its shore as traced from the public picture, in pixels of mid.webp (4 m)
west = [(910, 2315), (945, 2322), (985, 2338), (1020, 2355), (1070, 2368), (1160, 2405)]
north = [(60, 430), (125, 455), (145, 497), (190, 512), (260, 530), (310, 560), (385, 583), (410, 628), (470, 650), (560, 678), (595, 668), (635, 700), (655, 745), (710, 790), (760, 815), (850, 855), (895, 838), (900, 865), (960, 895), (1005, 900), (1030, 945), (1020, 985), (980, 1022), (910, 1022), (850, 1045),
         (870, 985), (865, 965), (800, 940), (735, 965), (725, 930), (725, 885), (650, 870), (600, 862), (545, 865), (490, 890), (455, 872), (430, 890), (405, 885), (410, 830), (385, 785), (345, 740), (290, 722), (200, 738), (170, 705), (185, 660), (180, 632), (60, 632)]
south = [(1180, 2555), (1172, 2515), (1085, 2508), (1030, 2512), (965, 2452), (995, 2448), (1040, 2430), (1045, 2400), (1020, 2390), (970, 2365), (930, 2335)]
shore = west + [(1200 + x * 2 / 3, 2150 + y * 2 / 3) for x, y in north] + south
if len(sys.argv) > 1: p = Image.open(WORLD + '/mid.webp').convert('RGB'); ImageDraw.Draw(p).line(shore + shore[:1], fill=(255, 0, 255), width=2); p.crop((880, 2280, 1920, 2880)).save(sys.argv[1])
mask = np.array(Image.open(WORLD + '/mask.webp').convert('RGB')); high, wide = mask.shape[:2]
fine = Image.new('1', (wide * FINE, high * FINE)); ImageDraw.Draw(fine).polygon([(x / 2 * FINE, y / 2 * FINE) for x, y in shore], fill=1); lake = np.array(fine)
away = (nd.distance_transform_edt(lake) - nd.distance_transform_edt(~lake)) * M / FINE; away = away.reshape(high, FINE, wide, FINE).mean((1, 3))
mask[..., 0] = np.maximum(mask[..., 0], np.clip(np.round(128 + away * 255 / 127), 0, 255).astype(np.uint8)); Image.fromarray(mask).save(WORLD + '/mask.webp', lossless=True, quality=100, method=6)
print(round(lake.sum() * (M / FINE) ** 2 / 1e4), 'hectares of lake,', os.path.getsize(WORLD + '/mask.webp') // 1000, 'KB')
