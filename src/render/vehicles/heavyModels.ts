// The close models of vans, buses, trucks and articulated lorries.
import { BUILDS } from './builds.ts';
import { TRIM } from './carModel.ts';
import { GLASS, LAMP, TAIL, type Section, type Shape, type Tone, type V } from './solid.ts';

export const CARGO = '#c9c8c2';
const FRAME = '#8d9094';
const SIGN = '#f2a11a';

/** One cut of a tall body: [x, floor, roof, half width as a share]. */
export type TallCut = [number, number, number, number];

/** A tall side with rounded sill and roof edge. */
export const tallSection = (half: number) => ([x, floor, top, share]: TallCut): Section => {
  const w = half * share;
  const waist = floor + (top - floor) * 0.45;
  return {
    x, side: [[floor, w * 0.94], [floor + 0.12, w], [waist, w], [top - 0.16, w * 0.965], [top - 0.05, w * 0.9],
      [top, w * 0.76]],
  };
};

/** A pane on both sides, its lower edge `z0` out and its upper `z1` (a side leaning in). */
export function sidePanes(shape: Shape, [x0, x1]: [number, number], [y0, y1]: [number, number], z0: number, z1: number,
  tone: Tone, lean = 0): void {
  shape.quad([x0, y0, z0], [x1, y0, z0], [x1 - lean, y1, z1], [x0, y1, z1], tone);
  shape.quad([x1, y0, -z0], [x0, y0, -z0], [x0, y1, -z1], [x1 - lean, y1, -z1], tone);
}

/** A screen across the vehicle, from its foot to its head. */
export function screen(shape: Shape, foot: [number, number], head: [number, number], half0: number, half1: number): void {
  const [[x0, y0], [x1, y1]] = [foot, head];
  const mid: V = [x0 + 0.05, y0, 0];
  const top: V = [x1 + 0.05, y1, 0];
  shape.quad([x0, y0, half0], mid, top, [x1, y1, half1], GLASS);
  shape.quad(mid, [x0, y0, -half0], [x1, y1, -half1], top, GLASS);
}

export function heavyWheels(shape: Shape, axles: readonly number[], half: number, radius: number): void {
  for (const x of axles) {
    for (const side of [-1, 1]) {
      shape.arch(x, side * (half + 0.007), radius, radius * 1.18, TRIM);
      shape.wheel(x, side * (half - 0.13), radius, 0.32, 10);
    }
  }
}

export function heavyLamps(shape: Shape, front: number, back: number, half: number, height: number): void {
  for (const side of [-1, 1]) {
    const z: [number, number] = side < 0 ? [-half * 0.82, -half * 0.52] : [half * 0.52, half * 0.82];
    shape.box([front - 0.05, front + 0.025], [height - 0.07, height + 0.08], z, LAMP);
    shape.box([back - 0.025, back + 0.05], [height + 0.05, height + 0.24], z, TAIL);
  }
}

const mirrors = (shape: Shape, x: number, y: number, half: number) => {
  for (const side of [-1, 1]) {
    const z: [number, number] = side < 0 ? [-half - 0.24, -half - 0.14] : [half + 0.14, half + 0.24];
    shape.box([x, x + 0.09], [y, y + 0.42], z, TRIM);
    shape.box([x + 0.02, x + 0.06], [y + 0.36, y + 0.4], side < 0 ? [-half - 0.16, -half * 0.9] : [half * 0.9, half + 0.16], TRIM);
  }
};

export function van(shape: Shape, paint: Tone = null): void {
  const { length, width, height } = BUILDS.van;
  const half = width / 2;
  const end = length / 2;
  const cuts: TallCut[] = [[end, 0.55, 0.92, 0.78], [end - 0.1, 0.42, 1.08, 0.92], [end - 0.75, 0.4, 1.3, 0.99],
    [end - 1.55, 0.4, height - 0.14, 1], [end - 2, 0.4, height, 1], [-end + 0.12, 0.4, height, 1],
    [-end, 0.5, height - 0.1, 0.94]];
  shape.loft(cuts.map(tallSection(half)), paint);
  screen(shape, [end - 0.72, 1.34], [end - 1.5, height - 0.16], half * 0.78, half * 0.72);
  sidePanes(shape, [end - 2.05, end - 1.0], [1.35, 2.14], half + 0.018, half * 0.98 + 0.018, GLASS, 0.6);
  for (let x = -end + 0.3; x < end - 2.5; x += 1.15) sidePanes(shape, [x, x + 1.0], [1.4, 2.1], half + 0.018, half * 0.98 + 0.018, GLASS);
  shape.box([end - 0.12, end + 0.02], [0.62, 0.86], [-half * 0.4, half * 0.4], TRIM);
  shape.box([end - 0.2, end - 0.02], [0.38, 0.58], [-half * 0.86, half * 0.86], TRIM);
  shape.box([-end - 0.015, -end + 0.1], [0.4, 0.62], [-half * 0.9, half * 0.9], TRIM);
  shape.box([-end - 0.012, -end + 0.05], [1.45, 2.1], [-half * 0.7, half * 0.7], GLASS);
  mirrors(shape, end - 1.05, 1.35, half);
  heavyLamps(shape, end, -end, half, 0.78);
  heavyWheels(shape, [end - 1.0, -end + 1.35], half, 0.37);
}

function bus(shape: Shape): void {
  const { length, width, height } = BUILDS.bus;
  const half = width / 2;
  const end = length / 2;
  const cuts: TallCut[] = [[end, 0.55, height - 0.3, 0.88], [end - 0.12, 0.38, height - 0.1, 0.97],
    [end - 0.5, 0.35, height - 0.05, 1], [-end + 0.4, 0.35, height - 0.05, 1], [-end + 0.08, 0.4, height - 0.12, 0.97],
    [-end, 0.55, height - 0.3, 0.9]];
  shape.loft(cuts.map(tallSection(half)), null);
  // proud of the body by enough not to flicker through it from far off
  const out = half + 0.022;
  const lean = half * 0.98 + 0.022;
  for (let x = -end + 0.45; x < end - 1.9; x += 1.62) sidePanes(shape, [x, x + 1.46], [1.35, 2.52], out, lean, GLASS);
  screen(shape, [end + 0.012, 1.05], [end + 0.006, 2.55], half * 0.84, half * 0.82);
  shape.box([-end - 0.012, -end + 0.05], [1.5, 2.4], [-half * 0.72, half * 0.72], GLASS);
  shape.box([end - 0.04, end + 0.02], [2.62, 2.86], [-half * 0.6, half * 0.6], SIGN);
  for (const x of [end - 1.65, -0.9]) {
    for (const leaf of [0, 0.58]) shape.quad([x + leaf, 0.45, out + 0.006], [x + leaf + 0.52, 0.45, out + 0.006],
      [x + leaf + 0.52, 2.5, lean + 0.006], [x + leaf, 2.5, lean + 0.006], GLASS);
  }
  sidePanes(shape, [-end + 0.3, end - 0.3], [0.98, 1.1], out, out, TRIM);
  shape.box([-2.8, 1.6], [height - 0.07, height + 0.13], [-half * 0.62, half * 0.62], CARGO);
  shape.box([-end - 0.02, -end + 0.3], [0.42, 0.72], [-half * 0.93, half * 0.93], TRIM);
  shape.box([end - 0.3, end + 0.02], [0.42, 0.68], [-half * 0.92, half * 0.92], TRIM);
  mirrors(shape, end - 0.25, 1.9, half);
  heavyLamps(shape, end, -end, half, 0.82);
  heavyWheels(shape, [end - 2.4, -end + 2.9], half, 0.5);
}

/** A forward-control cab from `back` to `front`, `top` high, with its screens and grille. */
function cab(shape: Shape, front: number, back: number, floor: number, top: number, half: number): void {
  const cuts: TallCut[] = [[front, floor + 0.1, floor + 0.95, 0.86], [front - 0.1, floor, floor + 1.15, 0.97],
    [front - 0.55, floor, top - 0.08, 0.99], [front - 0.85, floor, top, 1], [back + 0.08, floor, top, 1],
    [back, floor + 0.05, top - 0.08, 0.96]];
  shape.loft(cuts.map(tallSection(half)), null);
  const sill = floor + 1.18;
  screen(shape, [front - 0.09, sill], [front - 0.52, top - 0.15], half * 0.82, half * 0.76);
  sidePanes(shape, [back + 0.55, front - 0.3], [sill + 0.04, top - 0.3], half + 0.006, half * 0.975 + 0.012, GLASS, 0.34);
  shape.box([front - 0.09, front + 0.018], [floor + 0.35, floor + 0.85], [-half * 0.46, half * 0.46], TRIM);
  for (const y of [0.47, 0.61, 0.75]) shape.box([front - 0.07, front + 0.026], [floor + y, floor + y + 0.035], [-half * 0.44, half * 0.44], FRAME);
  shape.box([front - 0.25, front + 0.05], [floor - 0.12, floor + 0.18], [-half * 0.98, half * 0.98], FRAME);
  mirrors(shape, front - 0.4, sill, half);
}

/** A box body with framed edges, rear doors, side guards and mud flaps. */
function cargoBox(shape: Shape, back: number, front: number, floor: number, top: number, half: number): void {
  const side: [number, number][] = [[floor, half * 0.985], [floor + 0.08, half], [top - 0.08, half], [top, half * 0.965]];
  shape.loft([{ x: front, side }, { x: back, side }], CARGO);
  sidePanes(shape, [back, front], [floor, floor + 0.12], half + 0.006, half + 0.006, FRAME);
  for (const z of [-half * 0.96, 0, half * 0.96]) shape.box([back - 0.014, back], [floor + 0.05, top - 0.08], [z - 0.025, z + 0.025], FRAME);
  shape.box([back - 0.02, back + 0.1], [0.42, 0.55], [-half * 0.9, half * 0.9], TRIM);
  for (const z of [[-half * 0.92, -half * 0.6], [half * 0.6, half * 0.92]] as [number, number][]) {
    shape.box([back + 0.25, back + 0.28], [0.25, floor], z, TRIM);
  }
}

function truck(shape: Shape): void {
  const { length, width, height } = BUILDS.truck;
  const half = width / 2;
  const end = length / 2;
  shape.box([-end + 0.3, end - 0.5], [0.55, 0.95], [-half * 0.55, half * 0.55], TRIM);
  cab(shape, end, end - 2.1, 0.62, 2.75, half * 0.96);
  cargoBox(shape, -end, end - 2.35, 1.05, height, half);
  sidePanes(shape, [-end + 2.6, end - 3.0], [0.65, 0.78], half * 0.96, half * 0.96, FRAME);
  heavyLamps(shape, end, -end, half * 0.96, 0.86);
  heavyWheels(shape, [end - 1.25, -end + 1.5, -end + 2.7], half, 0.5);
}

function semi(shape: Shape): void {
  const { length, width, height } = BUILDS.semi;
  const half = width / 2;
  const end = length / 2;
  shape.box([-end + 0.4, end - 0.4], [0.75, 1.05], [-half * 0.52, half * 0.52], TRIM);
  cab(shape, end, end - 3.3, 0.68, 3.2, half * 0.95);
  // the roof fairing that leads the air over the trailer
  shape.loft([{ x: end - 1.2, side: [[3.15, half * 0.8], [3.2, half * 0.62]] },
    { x: end - 3.25, side: [[3.15, half * 0.92], [height - 0.12, half * 0.82]] }], null);
  cargoBox(shape, -end, end - 3.8, 1.2, height, half);
  for (const side of [-1, 1]) {
    const z: [number, number] = side < 0 ? [-half * 0.94, -half * 0.58] : [half * 0.58, half * 0.94];
    shape.box([end - 4.6, end - 3.5], [0.5, 1.05], z, FRAME); // fuel tanks
    shape.box([-end + 4.2, end - 6.4], [0.62, 0.9], z, CARGO); // side skirts
  }
  for (const side of [-1, 1]) shape.box([end - 3.5, end - 3.35], [1.1, 3.35], side < 0 ? [-half * 0.75, -half * 0.62] : [half * 0.62, half * 0.75], FRAME);
  heavyLamps(shape, end, -end, half * 0.95, 0.92);
  heavyWheels(shape, [end - 0.95, end - 3.9, end - 5.2, -end + 1.4, -end + 2.75], half, 0.52);
}

export const HEAVY = { van, bus, truck, semi };
