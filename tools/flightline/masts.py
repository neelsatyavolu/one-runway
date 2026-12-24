"""data/ksfo/masts.json: San Francisco's ramp floodlight masts [x, z, height], from OpenStreetMap with the Flightline model's corrections, heights from its lidar surface.
Usage: FLIGHTLINE= GROUND= masts.py   (needs numpy)"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from ground import DATA, FLIGHTLINE
from osm_frame import F
fix = json.load(open(FLIGHTLINE + '/airports/sfo.structures.json'))['light_mast_fixes']
import ground
z = np.load(FLIGHTLINE + '/data/cache/SFO/structures/surface_c678df7182ee.npz'); print({k: z[k].shape for k in z.files})
