"""Half-size copies (.small.webp) of the ground's largest pictures: an airport opens on them and fetches the sharp ones straight after.
A phone keeps the small one of `mid`, so that one stays good.
Run it after anything that changes near, mid, far, detail, roofs, field or wear. Usage: small_pictures.py [world-atl]   (Pillow, cwebp)"""
import os, subprocess, sys, tempfile
from PIL import Image
PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
for name in ('world/near', 'world/mid', 'world/far', 'world/detail', 'world-sfo/near', 'world-sfo/mid', 'world-sfo/far', 'world-sfo/roofs', 'world/field', 'world-sfo/field', 'world-sfo/wear', *(f'world-atl/{n}' for n in ('near', 'mid', 'far', 'roofs', 'field', 'wear'))):
    if len(sys.argv) > 1 and not name.startswith(sys.argv[1] + '/'): continue
    whole = Image.open(f'{PUBLIC}/{name}.webp').convert('RGB'); to = f'{PUBLIC}/{name}.small.webp'
    with tempfile.NamedTemporaryFile(suffix='.png') as t:
        whole.resize((whole.width // 2, whole.height // 2), Image.LANCZOS).save(t.name); subprocess.run(['cwebp', '-quiet', *(['-lossless'] if name.endswith(('field', 'wear')) else ['-q', '45' if name.endswith('near') else '74']), '-m', '6', t.name, '-o', to], check=True)
    print(name, os.path.getsize(f'{PUBLIC}/{name}.webp') // 1000, '->', os.path.getsize(to) // 1000, 'KB')
