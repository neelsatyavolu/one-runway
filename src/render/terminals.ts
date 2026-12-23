// Terminals, hangars, the tower and the car parks, raised from their mapped outlines.
import { Mesh, ShapeUtils, Vector2 } from 'three';
import data from '../../data/ksan/terminals.json';
import { type P2, lerp } from '../sim/geom.ts';
import { type Outline, type Step, bars, facade, lid, skin, sweep } from './facade.ts';
import { type Block, block } from './rig.ts';
import { Builder, type RGB, outset } from './solids.ts';

interface Shape { name: string; kind: string; p: [number, number][]; h?: string | null }
export const SHAPES = data as unknown as Shape[];
export const TERMINALS = SHAPES.filter((s) => s.kind === 'terminal');
const WHITE: RGB = [0.7, 0.7, 0.68], CONCRETE: RGB = [0.5, 0.485, 0.45], STONE: RGB = [0.5, 0.45, 0.37], ROOF: RGB = [0.6, 0.6, 0.58], GREY: RGB = [0.3, 0.31, 0.32], WOOD: RGB = [0.46, 0.33, 0.2], METAL: RGB = [0.34, 0.36, 0.37], DARK: RGB = [0.03, 0.035, 0.04];

/** Terminal 1 is three blocks: the concourse, the clerestory along its spine and the ticketing hall in front. */
/** Lamps on the garage roof: every 32.4 m, in two rows, on the lines between bays. */
export const ROOF_LAMPS: readonly P2[] = Array.from({ length: 24 }, (_, i): P2 => [900.2 + Math.floor(i / 2) * 32.4, i % 2 ? 566 : 532]);
export const CAR_PARK: P2[] = [[880, 508], [1300, 508], [1300, 596], [880, 596]];
const T1 = { roof: 15.2, spine: [[985, 296], [1500, 296], [1500, 317], [1306, 317], [1300, 336], [985, 336]] as P2[], spineTop: 20.4, hall: [[941, 322], [1194.6, 322], [1194.6, 368.9], [941, 368.9]] as P2[], hallTop: 21.5 };
const heightOf = (s: Shape): number => (s.name === 'Terminal 1' ? T1.roof : s.name.startsWith('Terminal 2 W') ? 13.6 : s.name.startsWith('Terminal') ? 12.4 : Number(s.h) || 13);

const inside = (x: number, z: number, p: Outline): boolean => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i]!, b = p[j]!; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on; } return on; };

/** Outlines and roof heights, for the camera to stay out of. */
export const solids = (): Block[] => [
  ...SHAPES.filter((s) => s.kind !== 'bridge').map((s) => block(s.p, heightOf(s) + 1.5)), block(T1.spine, T1.spineTop + 1.5), block(T1.hall, T1.hallTop + 2), block(CAR_PARK, 14.5),
];

/** A roof that shades the wall: soffit out, a leaning edge, a parapet and the deck inside it. */
function eaves(b: Builder, o: Outline, top: number, out: number, colour: RGB, under: RGB, floor: number, from = 0): void {
  const edge = 0.35 + out * 0.16;
  sweep(b, o, [from, top], [
    { out, y: top + out * 0.06, skin: 'soffit', colour: under }, { out: out + 0.3, y: top + out * 0.06 + edge, skin: 'plain', colour },
    { out: out - 0.25, y: top + out * 0.06 + edge, skin: 'plain', colour }, { out: out - 0.25, y: top + edge * 0.6, skin: 'plain', colour },
  ], floor);
  lid(b, outset(o, out - 0.25), top + edge * 0.6, ROOF);
}
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Air handlers with fans, ducts between them, skylights and vents. */
function machinery(b: Builder, o: Outline, y: number, seed: number, tries: number, keepOut: readonly Outline[] = []): void {
  const xs = o.map((p) => p[0]), zs = o.map((p) => p[1]), next = random(seed), taken: [number, number, number][] = [];
  b.tag = skin('plain');
  for (let k = 0; k < tries; k++) {
    const x = lerp(Math.min(...xs), Math.max(...xs), next()), z = lerp(Math.min(...zs), Math.max(...zs), next()), w = 3 + next() * 4, kind = next();
    const fits = [[-w, -w], [w, -w], [w, w], [-w, w]].every(([a, c]) => inside(x + a!, z + c!, o) && !keepOut.some((q) => inside(x + a!, z + c!, q))) && !taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + w + 2);
    if (!fits) continue; taken.push([x, z, w]);
    if (kind < 0.55) {
      const high = 1.5 + next() * 1.1; b.box(x, y - 0.7, z, w * 1.5, 1, w * 0.7, [0.3, 0.31, 0.32]); b.box(x, y + 0.25, z, w * 1.6, high, w * 0.8, k % 3 ? [0.52, 0.53, 0.53] : [0.42, 0.44, 0.45]);
      b.tag = skin('louvre'); b.box(x, y + 0.6, z, w * 1.62, high - 0.8, w * 0.82, METAL); b.tag = skin('plain');
      for (const f of [-0.45, 0, 0.45]) b.tube(x + f * w, y + 0.25 + high, z, 0.55, 0.22, DARK, 0.6, 10);
      if (next() < 0.7) { b.box(x + w * 1.4, y + 0.5, z, w * 1.2, 0.8, 0.9, [0.6, 0.6, 0.6]); b.box(x + w * 2, y - 0.7, z, 0.9, 2, 0.9, [0.6, 0.6, 0.6]); }
    } else if (kind < 0.8) { b.box(x, y, z, w * 1.5, 0.45, w * 0.7, WHITE); b.box(x, y + 0.45, z, w * 1.4, 0.12, w * 0.6, [0.1, 0.15, 0.17]); }
    else for (let i = 0; i < 4; i++) b.tube(x + (next() - 0.5) * w, y, z + (next() - 0.5) * w, 0.2 + next() * 0.2, 0.8 + next(), [0.5, 0.5, 0.5], 0.3, 8);
  }
}

function terminalOne(b: Builder, s: Shape): void {
  const floor = 5.1, o = s.p;
  sweep(b, o, [0, 0], [
    { out: 0, y: 4.5, skin: 'base', colour: CONCRETE }, { out: 0.7, y: 4.5, skin: 'plain', colour: CONCRETE }, { out: 0.7, y: floor, skin: 'plain', colour: WHITE }, { out: 0, y: floor, skin: 'plain', colour: WHITE },
    { out: 0, y: 12.2, skin: 'hall', colour: WHITE }, { out: 0, y: T1.roof, skin: 'panel', colour: WHITE },
  ], floor);
  bars(b, o, 6.08, 0.32, floor, T1.roof, 0.16, 0.65, [0.62, 0.63, 0.63], (_, z) => z < 340);
  eaves(b, o, T1.roof, 3.6, WHITE, WOOD, floor);
  machinery(b, o, T1.roof + 0.6, 11, 420, [outset(T1.spine, 5), outset(T1.hall, 5)]);
  sweep(b, T1.spine, [0, T1.roof], [{ out: 0, y: 16.6, skin: 'panel', colour: WHITE }, { out: 0, y: T1.spineTop, skin: 'hall', colour: WHITE }], 16.6 - 5);
  eaves(b, T1.spine, T1.spineTop, 2.6, WHITE, WHITE, 11.6);
  machinery(b, T1.spine, T1.spineTop + 0.5, 23, 60);
  // the ticketing hall: tall glass behind upright fins, under a deep timber-lined roof
  const hall = T1.hall;
  sweep(b, hall, [0, 0], [{ out: 0, y: 5.6, skin: 'lobby', colour: WHITE }], 0);
  sweep(b, hall, [0, 5.6], [{ out: 0.9, y: 5.6, skin: 'plain', colour: WHITE }, { out: 0.9, y: 6.5, skin: 'plain', colour: WHITE }, { out: 0, y: 6.5, skin: 'plain', colour: WHITE }, { out: 0, y: T1.hallTop - 1.2, skin: 'lobby', colour: WHITE }, { out: 0, y: T1.hallTop, skin: 'panel', colour: WHITE }], 6.5);
  bars(b, hall, 2.4, 0.6, 7, T1.hallTop, 0.14, 1.1, [0.45, 0.47, 0.48], (_, z, __, nz) => nz > 0.5 || z > 345);
  eaves(b, hall, T1.hallTop, 6.4, WHITE, WOOD, 6.5);
  machinery(b, hall, T1.hallTop + 0.9, 31, 90);
}
function terminalTwo(b: Builder, s: Shape, i: number): void {
  const west = s.name.includes('West'), top = heightOf(s), floor = 4.9, wall = west ? WHITE : STONE;
  const steps: Step[] = [{ out: 0, y: 4.4, skin: 'base', colour: west ? CONCRETE : STONE }, { out: 0.35, y: 4.4, skin: 'plain', colour: wall }, { out: 0.35, y: floor, skin: 'plain', colour: wall }, { out: 0, y: floor, skin: 'plain', colour: wall }];
  steps.push(...(west ? [{ out: 0, y: 11.6, skin: 'hall', colour: wall }, { out: 0, y: top, skin: 'panel', colour: wall }] : [{ out: 0, y: 5.8, skin: 'panel', colour: wall }, { out: 0, y: 9.4, skin: 'hall', colour: wall }, { out: 0, y: top, skin: 'panel', colour: wall }]) as Step[]);
  sweep(b, s.p, [0, 0], steps, floor);
  eaves(b, s.p, top, west ? 1.5 : 0.7, WHITE, WHITE, floor);
  machinery(b, s.p, top + 0.4, i + 41, 600);
}
function hangar(b: Builder, s: Shape): void {
  const h = heightOf(s), big = Math.abs(ShapeUtils.area(s.p.map(([x, z]) => new Vector2(x, z)))) > 500;
  sweep(b, s.p, [0, 0], [{ out: 0, y: h, skin: big ? 'hangar' : 'panel', colour: [0.56, 0.56, 0.53] }], 0);
  eaves(b, s.p, h, 0.5, WHITE, WHITE, 0);
}
function carPark(b: Builder): void {
  const o = CAR_PARK;
  sweep(b, o, [0, 0], [{ out: 0, y: 14.5, skin: 'deck', colour: [0.52, 0.5, 0.46] }, { out: -0.3, y: 14.5, skin: 'plain', colour: CONCRETE }, { out: -0.3, y: 13.4, skin: 'plain', colour: CONCRETE }], 0);
  lid(b, outset(o, -0.3), 13.4, [0.25, 0.245, 0.23], 'park');
  b.tag = skin('plain'); for (const [x, z] of ROOF_LAMPS) { b.tube(x, 13.4, z, 0.3, 0.7, CONCRETE, 0.3, 8); b.tube(x, 14.1, z, 0.1, 6.4, [0.3, 0.31, 0.32], 0.07, 6); b.box(x, 20.45, z, 2.4, 0.12, 0.4, [0.3, 0.31, 0.32]); }
}
/** The control tower stands apart so that it can step out of its own view. */
function towerMesh(look: Mesh['material']): Mesh {
  const c = new Builder(), [x, z] = [1497, -358], ring = (r: number, n = 8): P2[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos(((i + 0.5) / n) * 2 * Math.PI), z + r * Math.sin(((i + 0.5) / n) * 2 * Math.PI)]);
  const foot: P2[] = [[1462, -392], [1530, -392], [1530, -372], [1462, -372]];
  sweep(c, foot, [0, 0], [{ out: 0, y: 1, skin: 'panel', colour: STONE }, { out: 0, y: 6.4, skin: 'office', colour: STONE }, { out: 0, y: 7.4, skin: 'panel', colour: STONE }], 1); eaves(c, foot, 7.4, 0.6, WHITE, WHITE, 0);
  // the way in: a canopy on posts, a planter each side, steps of light along the door
  c.tag = skin('plain'); c.box(1531.8, 3.4, -382, 3.6, 0.3, 9, WHITE); for (const s of [-1, 1]) { c.tube(1533, 0, -382 + s * 4, 0.12, 3.4, GREY, 0.12, 8); c.box(1532, 0, -382 + s * 7.5, 1.8, 0.7, 4, STONE); }
  c.box(1530.15, 0, -382, 0.2, 2.6, 4.4, DARK);
  sweep(c, ring(5), [0, 0], [{ out: -0.7, y: 32, skin: 'panel', colour: [0.62, 0.59, 0.53] }, { out: 2.4, y: 35.5, skin: 'panel', colour: [0.52, 0.5, 0.46] }, { out: 2.4, y: 38, skin: 'office', colour: WHITE }, { out: 3.4, y: 38, skin: 'soffit', colour: WHITE }, { out: 3.4, y: 39, skin: 'plain', colour: WHITE }, { out: 1.1, y: 39, skin: 'plain', colour: GREY }, { out: 2.4, y: 43.2, skin: 'cab', colour: DARK }], 34);
  // the stair's windows, and grooves where one pour of concrete meets the next
  for (const side of [1, -1]) for (let i = 0; i < 8; i++) c.box(x, 9 + i * 2.8, z + side * (4.63 - (0.68 * (9 + i * 2.8)) / 32), 0.7, 1.5, 0.12, DARK);
  for (let i = 1; i < 8; i++) { const y = i * 4, r = 5.03 - (0.7 * y) / 32; sweep(c, ring(r), [0, y], [{ out: 0, y: y + 0.09, skin: 'plain', colour: [0.36, 0.34, 0.31] }], 34); }
  bars(c, ring(6.7), 5.1, 0.1, 39, 43.2, 0.12, 0.2, WHITE);
  eaves(c, ring(7.4), 43.2, 1, WHITE, WHITE, 0);
  c.tag = skin('plain'); for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI; c.tube(x + 8.2 * Math.cos(a), 39, z + 8.2 * Math.sin(a), 0.04, 1.1, GREY, 0.04, 4); }
  c.tube(x, 44, z, 0.15, 9, GREY, 0.08, 5); c.tube(x + 3, 44, z + 2, 1.1, 1.4, WHITE, 0.6, 10); c.tube(x - 3, 44, z + 1, 0.08, 5, GREY, 0.05, 5); c.tube(x - 2, 44, z - 3, 0.5, 1.8, WHITE, 0.5, 8);
  return new Mesh(c.build(), look);
}

export function terminalMesh(): { mesh: Mesh; tower: Mesh } {
  const b = new Builder(), look = facade();
  SHAPES.forEach((s, i) => { if (s.kind === 'bridge') return; if (s.name === 'Terminal 1') terminalOne(b, s); else if (s.kind === 'terminal') terminalTwo(b, s, i); else hangar(b, s); });
  carPark(b);
  const mesh = new Mesh(b.build(), look), tower = towerMesh(look);
  for (const m of [mesh, tower]) m.castShadow = m.receiveShadow = true;
  return { mesh, tower };
}
