"""What the maps put out in the bay: buildings there are marked as standing on piers, trees go. Run after build_homes.py. Needs pillow."""
import json, math, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'world'); mask = Image.open(f'{OUT}/mask.webp').convert('RGB')
def sea(x, z):
    """Metres from the shore, out in the water."""
    u, v = (x + 6760) / 16384 * mask.width, (z + 6144) / 12288 * mask.height
    return (mask.getpixel((int(u), int(v)))[0] / 255 - .502) * 127 if 0 <= u < mask.width and 0 <= v < mask.height else -9
def mark(b):
    p = b['p']; n = len(p) // 2; b.pop('pier', None)
    if sea(sum(p[::2]) / n, sum(p[1::2]) / n) > 1: b['pier'] = 1
    return b
h = json.load(open(f'{OUT}/homes.json')); t = json.load(open(f'{OUT}/things.json')); homes, blocks = [], h['blocks']
for k in range(0, len(h['homes']), 8):
    x, z, w, d, turn, high, tone, flat = one = h['homes'][k:k + 8]
    if sea(x, z) <= 1: homes += one; continue
    c, s = math.cos(turn / 100), math.sin(turn / 100); blocks.append({'p': [round(v, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)) for v in (x + (a * w * c - b * d * s) / 20, z + (a * w * s + b * d * c) / 20)], 'h': high / 10, 'c': [tone >> 16, tone >> 8 & 255, tone & 255]})
trees = [v for k in range(0, len(h['trees']), 2) if sea(*h['trees'][k:k + 2]) <= 0 for v in h['trees'][k:k + 2]]
kept = [v for k in range(0, len(t['trees']), 3) if sea(t['trees'][k], t['trees'][k + 2]) <= 0 for v in t['trees'][k:k + 3]]
print('homes over water', (len(h['homes']) - len(homes)) // 8, 'trees gone', (len(h['trees']) - len(trees)) // 2 + (len(t['trees']) - len(kept)) // 3)
h.update(homes=homes, blocks=[mark(b) for b in blocks], trees=trees); t.update(buildings=[mark(b) for b in t['buildings']], trees=kept)
print('on piers', sum('pier' in b for b in h['blocks'] + t['buildings']))
for name, v in (('homes', h), ('things', t)): json.dump(v, open(f'{OUT}/{name}.json', 'w'), separators=(',', ':'))
