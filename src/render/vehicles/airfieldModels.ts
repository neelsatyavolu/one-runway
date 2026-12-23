// Apron service vehicles in the colours of the airfield: a pushback tug, a belt loader, a fuel
// tanker, a catering lift truck and an airside bus. Low triangle counts: a few lofts and boxes.
// +x is forward, y up, z to the right; metres, resting on y = 0.
import type { BufferGeometry } from 'three';
import { TRIM } from './carModel.ts';
import { HEAVY, type TallCut, heavyLamps, heavyWheels, screen, sidePanes, tallSection } from './heavyModels.ts';
import { GLASS, LAMP, TAIL, type Shape, createShape } from './solid.ts';

const YELLOW = '#d6a90f';
const WHITE = '#e6e4dc';
const GREY = '#8d9094';
const ORANGE = '#e0701a';
const BLUE = '#17448f';
const SILVER = '#b9bcc0';

export interface AirfieldShape { body: BufferGeometry; beacon: { x: number; y: number; width: number } }

/** A cab from `back` to `front`, its floor at `floor`, with screen, side windows and a grille. */
function cab(shape: Shape, front: number, back: number, floor: number, top: number, half: number, tone: string): void {
  const cuts: TallCut[] = [[front, floor + 0.1, floor + 0.9, 0.88], [front - 0.1, floor, floor + 1.1, 0.97],
    [front - 0.55, floor, top - 0.08, 0.99], [front - 0.9, floor, top, 1], [back + 0.06, floor, top, 1], [back, floor + 0.05, top - 0.08, 0.96]];
  shape.loft(cuts.map(tallSection(half)), tone);
  const sill = floor + 1.1;
  screen(shape, [front - 0.1, sill], [front - 0.55, top - 0.12], half * 0.84, half * 0.78);
  sidePanes(shape, [back + 0.3, front - 0.35], [sill + 0.03, top - 0.2], half + 0.006, half * 0.98 + 0.012, GLASS, 0.3);
  shape.box([front - 0.08, front + 0.02], [floor + 0.3, floor + 0.8], [-half * 0.5, half * 0.5], TRIM);
}

const finish = (shape: Shape, beacon: AirfieldShape['beacon']): AirfieldShape => ({ body: shape.build(), beacon });

export function tug(): AirfieldShape {
  const shape = createShape();
  const half = 1.15;
  const cuts: TallCut[] = [[2.2, 0.35, 0.95, 0.85], [2.05, 0.3, 1.1, 0.97], [1.2, 0.3, 1.15, 1], [-2.0, 0.3, 1.15, 1], [-2.2, 0.35, 1.0, 0.92]];
  shape.loft(cuts.map(tallSection(half)), YELLOW);
  cab(shape, 0.9, -1.2, 1.15, 2.55, half * 0.9, YELLOW);
  shape.box([-2.2, 2.2], [0.25, 0.5], [-half * 0.5, half * 0.5], TRIM);
  shape.box([-1.5, 1.9], [0.45, 0.75], [-half - 0.01, half + 0.01], ORANGE); // fender stripe
  shape.box([2.2, 2.55], [0.3, 0.7], [-half * 0.9, half * 0.9], GREY); // bumper
  heavyLamps(shape, 2.15, -2.2, half * 0.9, 0.75);
  heavyWheels(shape, [1.35, -1.35], half, 0.5);
  return finish(shape, { x: -0.1, y: 2.55, width: 1.0 });
}

export function beltLoader(): AirfieldShape {
  const shape = createShape();
  const half = 1.05;
  const cuts: TallCut[] = [[2.9, 0.4, 0.9, 0.85], [2.75, 0.35, 1.05, 0.97], [1.6, 0.35, 1.3, 1], [-2.9, 0.35, 1.2, 1], [-3.0, 0.4, 1.1, 0.94]];
  shape.loft(cuts.map(tallSection(half)), WHITE);
  cab(shape, 2.7, 1.4, 1.0, 2.3, half * 0.92, WHITE);
  // the conveyor: a slope up from the body to the front, with side rails and rubber belt
  const top: [number, number] = [-3.9, 2.0];
  const foot: [number, number] = [1.2, 1.3];
  for (const z of [-half * 0.7, half * 0.7]) shape.box([top[0], foot[0]], [1.28, 1.38], [z - 0.04, z + 0.04], YELLOW);
  shape.quad([foot[0], foot[1], -half * 0.7], [foot[0], foot[1], half * 0.7], [top[0], top[1], half * 0.7], [top[0], top[1], -half * 0.7], TRIM);
  shape.quad([foot[0], foot[1], half * 0.7], [foot[0], foot[1], -half * 0.7], [top[0], top[1], -half * 0.7], [top[0], top[1], half * 0.7], TRIM);
  shape.box([-4.0, -3.8], [1.4, 2.3], [-half * 0.75, -half * 0.65], YELLOW);
  shape.box([-4.0, -3.8], [1.4, 2.3], [half * 0.65, half * 0.75], YELLOW);
  shape.box([-3.05, 2.9], [0.2, 0.4], [-half * 0.9, half * 0.9], TRIM);
  shape.box([-2.0, 1.2], [0.9, 1.05], [-half - 0.01, half + 0.01], YELLOW);
  heavyLamps(shape, 2.85, -3.0, half * 0.9, 0.7);
  heavyWheels(shape, [1.9, -1.8], half, 0.45);
  return finish(shape, { x: 1.9, y: 2.3, width: 0.8 });
}

export function fuelTruck(): AirfieldShape {
  const shape = createShape();
  const half = 1.25;
  shape.box([-4.7, 4.5], [0.7, 1.05], [-half * 0.6, half * 0.6], TRIM);
  cab(shape, 4.7, 2.7, 0.75, 2.95, half * 0.95, WHITE);
  // the tank: an eight-sided barrel with domed ends
  const side = (r: number): [number, number][] => [[1.15, r * 0.55], [1.5, r * 0.93], [2.3, r], [3.05, r * 0.85], [3.4, r * 0.4], [3.45, 0]];
  const section = (x: number, r: number) => ({ x, side: side(r) });
  shape.loft([section(2.45, 0.7), section(2.2, 1.0), section(-4.3, 1.0), section(-4.55, 0.7)].map((s) => ({ ...s, side: s.side })), WHITE);
  shape.box([-4.3, 2.2], [3.38, 3.62], [-0.28, 0.28], GREY); // dome walkway
  shape.box([-4.3, 2.2], [1.95, 2.1], [-half - 0.02, half + 0.02], ORANGE);
  shape.box([-4.3, 2.2], [2.1, 2.55], [-half - 0.02, half + 0.02], WHITE);
  shape.box([-4.6, -4.3], [0.4, 1.4], [-half * 0.5, -half * 0.3], GREY); // hose reel
  heavyLamps(shape, 4.7, -4.7, half * 0.95, 0.9);
  heavyWheels(shape, [3.9, -2.9, -4.1], half, 0.52);
  return finish(shape, { x: 3.3, y: 2.95, width: 1.4 });
}

export function cateringTruck(): AirfieldShape {
  const shape = createShape();
  const half = 1.2;
  shape.box([-3.9, 3.6], [0.7, 1.1], [-half * 0.6, half * 0.6], TRIM);
  cab(shape, 3.9, 2.0, 0.75, 2.75, half * 0.95, WHITE);
  shape.loft([{ x: 1.8, side: [[1.1, half * 0.97], [1.2, half], [3.3, half], [3.45, half * 0.9]] },
    { x: -3.9, side: [[1.1, half * 0.97], [1.2, half], [3.3, half], [3.45, half * 0.9]] }], WHITE);
  sidePanes(shape, [-3.7, 1.6], [1.9, 2.0], half + 0.007, half + 0.007, BLUE);
  sidePanes(shape, [-3.3, -1.7], [2.2, 3.0], half + 0.01, half + 0.01, GLASS); // roller door
  shape.box([-4.1, -3.9], [1.1, 1.4], [-half * 0.8, half * 0.8], TRIM); // rear bumper bar
  for (const z of [-half * 0.9, half * 0.9]) shape.box([-3.5, 1.2], [0.7, 1.1], [z - 0.06, z + 0.06], GREY); // scissor legs
  heavyLamps(shape, 3.9, -3.9, half * 0.95, 0.9);
  heavyWheels(shape, [3.2, -2.6], half, 0.52);
  return finish(shape, { x: 3.0, y: 2.75, width: 1.2 });
}

export function airsideBus(): AirfieldShape {
  const shape = createShape();
  HEAVY.bus(shape);
  sidePanes(shape, [-5.5, 5.5], [0.5, 0.9], 1.272, 1.272, YELLOW);
  sidePanes(shape, [-5.5, 5.5], [0.9, 0.98], 1.272, 1.272, SILVER);
  shape.box([-5.9, -5.7], [0.5, 0.7], [-0.9, 0.9], TAIL);
  shape.box([5.9, 6.1], [0.5, 0.7], [-0.9, 0.9], LAMP);
  return finish(shape, { x: 0, y: 3.4, width: 1.2 });
}
