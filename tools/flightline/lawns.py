"""Takes the trees off the ball fields, fairways and other lawns round the airport: in the picture a lawn is a broad light green, a tree's crown a dark one.
Changes 'trees' in public/world-*/homes.json; run tools/town.mjs after it. Usage: AIRPORT= lawns.py   (numpy, scipy, Pillow)"""
import json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from ground import ATL, WORLD
(X, Z), M = (-6692, -5144) if ATL else (-6392, -5744), 4; OWN = (-1000, 2840, -1100, 4020) if ATL else (-1480, 2360, -700, 4420); LEAST = 2500  # square metres
pic = np.asarray(Image.open(WORLD + '/mid.webp').convert('RGB'), float); light = pic @ [.3, .59, .11]
lawn = (pic[..., 1] - np.maximum(pic[..., 0], pic[..., 2]) > 1) & (light > 88) & (light < 150)
lawn = nd.binary_dilation(nd.binary_opening(nd.uniform_filter(lawn.astype(float), 5) > .6, iterations=3)); piece, n = nd.label(lawn); size = nd.sum_labels(lawn, piece, range(n + 1)) * M * M
lawn &= size[piece] > LEAST; lawn[(OWN[0] - Z) // M:(OWN[1] - Z) // M, (OWN[2] - X) // M:(OWN[3] - X) // M] = False  # the airport has a picture of its own
homes = json.load(open(WORLD + '/homes.json')); trees = np.array(homes['trees']).reshape(-1, 2)
on = lawn[((trees[:, 1] - Z) // M).clip(0, lawn.shape[0] - 1), ((trees[:, 0] - X) // M).clip(0, lawn.shape[1] - 1)]
homes['trees'] = trees[~on].ravel().tolist(); json.dump(homes, open(WORLD + '/homes.json', 'w'), separators=(',', ':')); print(int(on.sum()), 'trees off the lawns,', int((~on).sum()), 'left')
