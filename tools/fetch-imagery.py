"""Download the public-domain inputs of the surroundings: USDA NAIP aerial pictures (US Geological
Survey, The National Map) and elevation tiles (Mapzen Terrain Tiles on AWS). Usage: fetch-imagery.py <cache dir>"""
import math, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from osm_frame import Frame, load
from areas import ABOUT, AREAS
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
f = Frame(load('airfield'))
R = 6378137.0
def merc(lat, lon): return R * math.radians(lon), R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
def lonlat(x, z):
    e, n = x * f.ux + z * f.un, x * f.un - z * f.ux
    return f.lat0 + n / f.ky, f.lon0 + e / f.kx
jobs = []
for name, a in AREAS.items():
    c = [merc(*lonlat(x, z)) for x in (a['x0'], a['x1']) for z in (a['z0'], a['z1'])]
    x0, x1 = min(p[0] for p in c), max(p[0] for p in c); y0, y1 = min(p[1] for p in c), max(p[1] for p in c)
    res = a['m'] / math.cos(math.radians(f.lat0)); side = 2000 * res
    nx, ny = math.ceil((x1 - x0) / side), math.ceil((y1 - y0) / side)
    open(f'{OUT}/{name}.txt', 'w').write(f'{x0} {y1} {res} {nx} {ny}')
    for i in range(nx):
        for j in range(ny):
            box = f'{x0 + i * side},{y1 - (j + 1) * side},{x0 + (i + 1) * side},{y1 - j * side}'
            for kind, bands in (('rgb', '0,1,2'), ('nir', '3')) if a.get('nir') else (('rgb', '0,1,2'),):
                jobs.append((f'{OUT}/{name}_{kind}_{i}_{j}.jpg', f'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox={box}&bboxSR=3857&imageSR=3857&size=2000,2000&bandIds={bands}&format=jpg&compressionQuality=90&f=image'))
def tile(lat, lon, z):
    n = 2 ** z; t = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(t)) / math.pi) / 2 * n)
for z, r in ((13, 9000), (10, 45000)):
    ps = [tile(*lonlat(x, y), z) for x in (ABOUT[0] - r * 1.2, ABOUT[0] + r * 1.2) for y in (ABOUT[1] - r * 1.2, ABOUT[1] + r * 1.2)]
    for i in range(min(p[0] for p in ps), max(p[0] for p in ps) + 1):
        for j in range(min(p[1] for p in ps), max(p[1] for p in ps) + 1):
            jobs.append((f'{OUT}/dem_{z}_{i}_{j}.png', f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{i}/{j}.png'))
def get(job):
    path, url = job
    if os.path.exists(path) and os.path.getsize(path) > 500: return True
    for _ in range(3):
        if subprocess.run(['curl', '-sf', '-m', '50', '-o', path, url]).returncode == 0: return True
    print('failed', os.path.basename(path)); return False
with ThreadPoolExecutor(5) as pool: done = list(pool.map(get, jobs))
print(sum(done), 'of', len(jobs))
