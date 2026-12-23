# Packs close-up ground detail from Poly Haven photographs (CC0) into one picture: asphalt in red, concrete in
# green, dry grass and soil in blue, each evened out so that only the fine grain is left. Usage: build_detail.py <folder of downloads>
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
S = 1024; src = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/world/detail.webp')
def grain(name, blur, gain):
    a = np.asarray(Image.open(f'{src}/{name}.Diffuse.jpg').convert('L').resize((S, S), Image.LANCZOS)).astype(float)
    flat = a - nd.gaussian_filter(a, blur, mode='wrap'); return np.clip(128 + flat / flat.std() * gain, 0, 255)
soil = .55 * (grain('aerial_grass_rock', 90, 34) - 128) + .75 * (grain('gravelly_sand', 40, 30) - 128) + 128
Image.fromarray(np.stack([grain('asphalt_04', 60, 30), grain('concrete_floor_worn_001', 120, 30), np.clip(soil, 0, 255)], -1).astype(np.uint8)).save(out, quality=82, method=6)
print(os.path.getsize(out) // 1000, 'KB')
