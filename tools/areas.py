"""The three nested pictures of the ground, in the runway frame; m is metres per pixel. `about`: the middle of the airport."""
import os
AREAS = {
    'ksan': {
        'near': dict(x0=-1130, x1=3990, z0=-1280, z1=1280, m=1.25, nir=True),
        'mid': dict(x0=-6760, x1=9624, z0=-6144, z1=6144, m=4.0, nir=True),
        'far': dict(x0=-29290, x1=32150, z0=-30720, z1=30720, m=30.0),
    },
    'ksfo': {
        'near': dict(x0=-700, x1=4420, z0=-1480, z1=2360, m=1.25, nir=True),
        'mid': dict(x0=-6392, x1=9992, z0=-5744, z1=6544, m=4.0, nir=True),
        'far': dict(x0=-28920, x1=32520, z0=-30320, z1=31120, m=30.0),
    },
    'katl': {
        'near': dict(x0=-1100, x1=4020, z0=-1000, z1=2840, m=1.25, nir=True),
        'mid': dict(x0=-6692, x1=9692, z0=-5144, z1=7144, m=4.0, nir=True),
        'far': dict(x0=-29220, x1=32220, z0=-29720, z1=31720, m=30.0),
    },
}[os.environ.get('AIRPORT', 'ksan')]
ABOUT = {'ksan': (1430, 0), 'ksfo': (1800, 400), 'katl': (1500, 1000)}[os.environ.get('AIRPORT', 'ksan')]

HERE = os.path.dirname(os.path.abspath(__file__)); CODE = os.environ.get('AIRPORT', 'ksan'); SFO = CODE == 'ksfo'
HUB = CODE != 'ksan'  # built from the Flightline model (tools/flightline)
DATA = os.path.join(HERE, '..', 'data', CODE); WORLD = os.path.join(HERE, '..', 'public', {'ksan': 'world', 'ksfo': 'world-sfo', 'katl': 'world-atl'}[CODE])
# FIELD: metres above the sea of the pavement. FLAT: x0, x1, z0, z1 levelled for the planes. FINE: where the land's mesh is close-grained.
# ROADS, LANES, HOMES, PARKS: x0, x1, z0, z1 within which main roads, side streets, homes and car parks are kept.
# BARE: no mapped trees. FIELD_RECT: the picture of distances to paving and paint.
SITE = {
    'ksan': dict(field=5.0, flat=(-160, 2960, -470, 720), fine=(-1200, 4200, -1200, 1300), bare=[(-200, 3000, -330, 330), (525, 2080, 126, 605)], demolished=(525, 2080, 126, 505), ramp=(-900, 3000, -340, 380), rect=dict(x0=-260, z0=-640, w=3360, h=1320), own=(-260, 2950, -700, 760), quiet=(-500, 3100, -750, 900), town=((2900, 7000), (-3900, -450)), streets=(-330, 2990, -760, 880), roads=(-1500, 6500, -3200, 2600), lanes=(-4300, 7700, -1800, 1600), homes=None, parks=(-3000, 5200, -1900, 1700)),
    'ksfo': dict(field=4.6, flat=(-420, 3680, -1010, 1880), fine=(-900, 4300, -1500, 2300), bare=[(-300, 3700, -190, 440), (430, 2350, 380, 1880), (1700, 2350, -1010, 1880)], demolished=None, ramp=(-400, 3700, -1000, 1900), rect=dict(x0=-340, z0=-1040, w=4060, h=2960), own=(-250, 3700, -700, 1800), quiet=(-250, 3700, -1000, 1900), town=((-2900, -300), (-300, 2600)), streets=(-250, 3700, -700, 1800), roads=(-3300, 2600, -3600, 4300), lanes=(-3600, 3000, -3400, 4300), homes=(-3600, 3000, -3400, 4300), parks=(-2200, 3800, -2200, 3000)),
    'katl': dict(field=305, flat=(-900, 3300, -700, 3500), fine=(-1200, 3800, -900, 2700), bare=[(-900, 3300, -160, 480), (-450, 1700, 480, 2100), (-900, 3300, 1500, 2480)], demolished=None, ramp=(-900, 3200, -600, 2400), rect=dict(x0=-880, z0=-560, w=4060, h=3040), own=(-900, 3250, -600, 2400), quiet=(-900, 3250, -600, 2400), town=((-4200, -900), (-900, 5200)), streets=(-900, 3250, -600, 2400), roads=(-3600, 6200, -2600, 4300), lanes=(-3000, 5600, -2300, 3700), homes=(-2900, 5600, -2300, 3600), parks=(-2300, 4400, -1700, 3000)),
}[CODE]
