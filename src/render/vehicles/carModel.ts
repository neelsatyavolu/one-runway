// The close models of cars, SUVs and pickups: a rounded body drawn through cuts, a curved
// glass house, wheels in their arches, and the lamps, grille, plates and door seams.
import { BUILDS } from './builds.ts';
import { GLASS, LAMP, TAIL, type Section, type Shape, type Tone, type V } from './solid.ts';

export const TRIM = '#16171a';
const CHROME = '#9aa0a6';
const PLATE = '#d9dccf';

export type CarKind = 'sedan' | 'hatch' | 'suv' | 'pickup';

/** One cut of a car's body: [x, floor, shoulder, half width as a share of the vehicle's]. */
type Cut = [number, number, number, number];

interface Car {
  body: Cut[]; // front to back
  /** The glass house: x of the windscreen's foot, the roof's ends and the rear window's foot. */
  glass: { screen: number; front: number; back: number; tail: number; quarter: number };
  belt: number;
  height: number;
  wheel: number; // radius
}

const CARS: Record<CarKind, Car> = {
  sedan: {
    body: [[2.37, 0.46, 0.62, 0.66], [2.31, 0.34, 0.68, 0.83], [2.14, 0.29, 0.75, 0.93], [1.75, 0.27, 0.82, 0.985],
      [1.05, 0.27, 0.92, 1], [0, 0.27, 0.93, 1], [-1.55, 0.27, 0.97, 1], [-2.1, 0.3, 0.98, 0.95],
      [-2.31, 0.37, 0.95, 0.86], [-2.37, 0.5, 0.84, 0.72]],
    glass: { screen: 1.12, front: 0.3, back: -0.9, tail: -1.72, quarter: -1.2 }, belt: 0.91, height: 1.45, wheel: 0.33,
  },
  hatch: {
    body: [[2.12, 0.46, 0.64, 0.66], [2.06, 0.34, 0.71, 0.84], [1.9, 0.29, 0.79, 0.94], [1.55, 0.27, 0.86, 0.985],
      [0.95, 0.27, 0.95, 1], [-0.4, 0.27, 0.97, 1], [-1.65, 0.28, 1.01, 1], [-1.96, 0.32, 1.01, 0.95],
      [-2.08, 0.4, 0.97, 0.86], [-2.12, 0.52, 0.86, 0.74]],
    glass: { screen: 1.0, front: 0.18, back: -1.55, tail: -2.05, quarter: -1.6 }, belt: 0.95, height: 1.5, wheel: 0.32,
  },
  suv: {
    body: [[2.4, 0.56, 0.78, 0.7], [2.34, 0.42, 0.9, 0.86], [2.16, 0.36, 0.99, 0.95], [1.8, 0.34, 1.05, 0.99],
      [1.1, 0.34, 1.12, 1], [-0.4, 0.34, 1.13, 1], [-1.9, 0.34, 1.15, 1], [-2.24, 0.39, 1.14, 0.96],
      [-2.36, 0.48, 1.1, 0.9], [-2.4, 0.6, 0.96, 0.8]],
    glass: { screen: 1.14, front: 0.42, back: -2.0, tail: -2.32, quarter: -2.02 }, belt: 1.09, height: 1.75, wheel: 0.37,
  },
  pickup: {
    body: [[2.8, 0.64, 0.9, 0.74], [2.74, 0.5, 1.04, 0.88], [2.55, 0.44, 1.12, 0.96], [2.2, 0.42, 1.16, 1],
      [1.45, 0.42, 1.21, 1], [0.4, 0.42, 1.21, 1], [-0.75, 0.42, 1.21, 1]],
    glass: { screen: 1.5, front: 0.8, back: -0.55, tail: -0.72, quarter: -0.56 }, belt: 1.19, height: 1.9, wheel: 0.4,
  },
};

/** A car's side from the sill to the top: tucked under, full at the waist, rounded over. */
const sectionOf = (half: number) => ([x, floor, shoulder, share]: Cut): Section => {
  const w = half * share;
  const waist = Math.min(floor + 0.34, shoulder - 0.14);
  return {
    x, side: [[floor, w * 0.88], [floor + 0.09, w * 0.975], [waist, w], [shoulder - 0.13, w * 0.985],
      [shoulder - 0.045, w * 0.94], [shoulder, w * 0.83], [shoulder + 0.022, w * 0.46]],
  };
};

const BULGE_M = 0.07; // how far the middle of a screen stands proud of its pillars

/** Curved screens and side windows under a crowned, painted roof. */
function glassHouse(shape: Shape, { glass, belt, height }: Car, half: number, paint: Tone): void {
  const { screen, front, back, tail, quarter } = glass;
  const foot = half * 0.87;
  const eave = half * 0.72;
  const roof: [number, number][] = [[front, height - 0.07], [(front + back) / 2, height - 0.03], [back, height - 0.08]];
  const [[fx, fy], [mx, my], [bx, by]] = roof as [[number, number], [number, number], [number, number]];
  const low = belt - 0.03;
  const b = BULGE_M;
  shape.quad([screen, low, foot], [screen + b, low, 0], [fx + b, fy, 0], [fx, fy, eave], GLASS);
  shape.quad([screen + b, low, 0], [screen, low, -foot], [fx, fy, -eave], [fx + b, fy, 0], GLASS);
  shape.quad([tail, low, -foot], [tail - b, low, 0], [bx - b, by, 0], [bx, by, -eave], GLASS);
  shape.quad([tail - b, low, 0], [tail, low, foot], [bx, by, eave], [bx - b, by, 0], GLASS);
  shape.triangle([fx, fy, eave], [fx + b, fy, 0], [fx, fy, -eave], paint);
  shape.triangle([bx, by, -eave], [bx - b, by, 0], [bx, by, eave], paint);
  for (let i = 0; i + 1 < roof.length; i++) {
    const [[ax, ay], [cx, cy]] = [roof[i]!, roof[i + 1]!];
    const strips: [number, number, number, number][] = [[eave, 0, eave * 0.8, 0.038], [eave * 0.8, 0.038, 0, 0.055],
      [0, 0.055, -eave * 0.8, 0.038], [-eave * 0.8, 0.038, -eave, 0]];
    for (const [z0, up0, z1, up1] of strips) {
      shape.quad([cx, cy + up0, z0], [ax, ay + up0, z0], [ax, ay + up1, z1], [cx, cy + up1, z1], paint);
    }
  }
  const lip: [number, number][] = [[eave, 0], [eave * 0.8, 0.038], [0, 0.055], [-eave * 0.8, 0.038], [-eave, 0]];
  for (let i = 1; i + 1 < lip.length; i++) {
    const [[az, au], [cz, cu]] = [lip[i]!, lip[i + 1]!];
    shape.triangle([fx, fy, eave], [fx, fy + au, az], [fx, fy + cu, cz], paint);
    shape.triangle([bx, by, eave], [bx, by + cu, cz], [bx, by + au, az], paint);
  }
  for (const side of [-1, 1]) {
    /** Faces listed anticlockwise as seen from the right; mirrored for the left. */
    const face = (corners: V[], tone: Tone, out = 0) => {
      const at = corners.map(([x, y, w]): V => [x, y, side * (w + out)]);
      const order = side > 0 ? at : [...at].reverse();
      for (let i = 1; i + 1 < order.length; i++) shape.triangle(order[0]!, order[i]!, order[i + 1]!, tone);
    };
    face([[quarter, low, foot], [screen, low, foot], [fx, fy, eave], [mx, my, eave], [bx, by, eave]], GLASS);
    face([[tail, low, foot], [quarter, low, foot], [bx, by, eave]], paint);
    face([[screen - 0.09, low, foot], [screen, low, foot], [fx, fy, eave], [fx - 0.09, fy, eave]], paint, 0.008);
    const middle = (screen + quarter) / 2 - 0.2;
    face([[middle - 0.05, low, foot], [middle + 0.06, low, foot], [middle + 0.02, my - 0.01, eave], [middle - 0.08, my - 0.01, eave]], TRIM, 0.01);
  }
}

/** A thin pane on the right or left side, `z` metres out. */
const onSides = (shape: Shape, x: [number, number], y: [number, number], z: [number, number], tone: Tone) => {
  shape.box(x, y, z, tone);
  shape.box(x, y, [-z[1], -z[0]], tone);
};

function details(shape: Shape, kind: CarKind, front: number, back: number, half: number, paint: Tone): void {
  const { glass: { screen }, belt } = CARS[kind];
  const nose = kind === 'pickup' || kind === 'suv' ? 0.14 : 0;
  // door mirrors on their stalks
  onSides(shape, [screen - 0.17, screen + 0.03], [belt + 0.02, belt + 0.16], [half + 0.02, half + 0.17], paint);
  onSides(shape, [screen - 0.1, screen - 0.04], [belt + 0.02, belt + 0.05], [half * 0.86, half + 0.03], TRIM);
  // door seams and handles
  for (const x of [screen - 0.22, (screen + CARS[kind].glass.quarter) / 2 - 0.2]) {
    onSides(shape, [x, x + 0.014], [0.42 + nose, belt - 0.12], [half * 0.97, half + 0.004], TRIM);
    onSides(shape, [x - 0.28, x - 0.12], [belt - 0.2, belt - 0.165], [half * 0.97, half + 0.012], CHROME);
  }
  // grille, bumpers, plates and lamps wrapping the corners
  shape.box([front - 0.06, front + 0.012], [0.52 + nose, 0.62 + nose], [-half * 0.32, half * 0.32], TRIM);
  shape.box([front - 0.05, front + 0.018], [0.6 + nose, 0.62 + nose], [-half * 0.32, half * 0.32], CHROME);
  shape.box([front - 0.16, front - 0.01], [0.3 + nose, 0.42 + nose], [-half * 0.6, half * 0.6], TRIM);
  shape.box([front - 0.02, front + 0.024], [0.4 + nose, 0.5 + nose], [-0.16, 0.16], PLATE);
  shape.box([back + 0.01, back + 0.15], [0.32 + nose, 0.46 + nose], [-half * 0.6, half * 0.6], TRIM);
  shape.box([back - 0.014, back + 0.03], [0.62 + nose, 0.74 + nose], [-0.16, 0.16], PLATE);
  for (const side of [-1, 1]) {
    const z: [number, number] = side < 0 ? [-half * 0.74, -half * 0.4] : [half * 0.4, half * 0.74];
    shape.box([front - 0.12, front + 0.004], [0.57 + nose, 0.67 + nose], z, LAMP);
    shape.box([back - 0.004, back + 0.12], [0.68 + nose, 0.82 + nose], z, TAIL);
  }
}

function bed(shape: Shape, back: number, half: number, paint: Tone): void {
  shape.box([back, -0.75], [0.45, 0.72], [-half, half], paint, TRIM);
  for (const z of [[-half, -half + 0.12], [half - 0.12, half]] as [number, number][]) shape.box([back, -0.75], [0.72, 1.19], z, paint);
  shape.box([back, back + 0.12], [0.72, 1.14], [-half + 0.12, half - 0.12], paint);
}

/** A car of `kind`, in its own paint or a fleet's. */
export function car(shape: Shape, kind: CarKind, paint: Tone = null): void {
  const spec = CARS[kind];
  const { body, wheel } = spec;
  const { width, length } = BUILDS[kind];
  const half = width / 2;
  const front = body[0]![0];
  const back = kind === 'pickup' ? -length / 2 : body[body.length - 1]![0];
  shape.loft(body.map(sectionOf(half)), paint);
  glassHouse(shape, spec, half, paint);
  shape.box([back + 0.5, front - 0.5], [0.22, 0.36], [-half * 0.86, half * 0.86], TRIM);
  if (kind === 'pickup') bed(shape, back, half, paint);
  details(shape, kind, front, back, half, paint);
  const axles = [length / 2 - 0.88, -length / 2 + 0.95];
  for (const x of axles) {
    for (const side of [-1, 1]) {
      shape.arch(x, side * (half + 0.006), wheel, wheel * 1.2, TRIM);
      shape.wheel(x, side * (half - 0.095), wheel, 0.25, 10);
    }
  }
}
