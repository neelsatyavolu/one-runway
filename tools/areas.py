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
}[os.environ.get('AIRPORT', 'ksan')]
ABOUT = {'ksan': (1430, 0), 'ksfo': (1800, 400)}[os.environ.get('AIRPORT', 'ksan')]
