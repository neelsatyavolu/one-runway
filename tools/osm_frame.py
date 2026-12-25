"""OpenStreetMap extracts in the runway frame (see extract_airfield.py)."""
import json, math, os
AIRPORT = os.environ.get('AIRPORT', 'ksan')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', AIRPORT)
WORLD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', {'ksan': 'world', 'ksfo': 'world-sfo', 'katl': 'world-atl'}[AIRPORT])
LENGTH = {'ksan': 2865.4, 'ksfo': 11870 * .3048, 'katl': 9000 * .3048}[AIRPORT]
# San Francisco is laid out along 10L/28R, whose pavement ends are surveyed (FAA NASR, 26 Nov 2026)
SURVEYED = {'ksfo': ((37.62873872, -122.39339186), (37.61353361, -122.35714111)),
            'katl': ((33.64953438, -84.43902563), (33.64954208, -84.40945391))}   # and Atlanta along 8L/26R

def load(name):
    p = os.path.join(ROOT, 'raw', name + '.json')
    return json.load(open(p))['elements'] if os.path.exists(p) else []

def runway_ends(elements):
    pts = [(g['lat'], g['lon']) for e in elements if e.get('tags', {}).get('aeroway') == 'runway' for g in e.get('geometry', [])]
    west = min(pts, key=lambda p: p[1]); east = max(pts, key=lambda p: p[1])
    return west, east

class Frame:
    def __init__(self, elements):
        west, east = SURVEYED.get(AIRPORT) or runway_ends(elements)
        self.lat0, self.lon0 = west
        self.ky = 110_900.0 ; self.kx = 111_320.0 * math.cos(math.radians(west[0]))
        dx, dn = self._en(*east)
        self.drawn = math.hypot(dx, dn)
        self.ux, self.un = dx / self.drawn, dn / self.drawn
    def _en(self, lat, lon): return (lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky
    def __call__(self, lat, lon):
        e, n = self._en(lat, lon)
        return [round(e * self.ux + n * self.un, 1), round(e * self.un - n * self.ux, 1)]  # z: to the right of eastbound = south
    @property
    def bearing(self): return math.degrees(math.atan2(self.ux, self.un)) % 360
