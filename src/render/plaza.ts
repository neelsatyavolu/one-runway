// Terminal 2's parking plaza and the open car park beside it, traced from the aerial photograph.
import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { P2 } from '../sim/geom.ts';
import { type ParkedCar, park } from './cars.ts';
import { facade, lid, skin, sweep } from './facade.ts';
import { patch } from './shared.ts';
import { Builder, type RGB, outset } from './solids.ts';

const PLAZA: P2[] = [[200, 657], [492, 580], [502, 602], [502, 626], [448, 692], [438, 706], [418, 717], [345, 737], [312, 741], [264, 727], [222, 731]];
const OPEN: P2[] = [[509, 584], [588, 550], [597, 563], [597, 621], [509, 613]];
export const PLAZA_TOP = 11.6; const DECK = 10.5, GROUND = 0.12;
export const PLAZA_OUTLINE: readonly P2[] = PLAZA;
/** Openings that let daylight down through the floors, along the rows. */
const WELLS: readonly (readonly [P2, P2])[] = [[[265, 657], [279, 714]], [[343, 636], [361, 708]], [[421, 615], [437, 676]]];
const CONCRETE: RGB = [0.5, 0.49, 0.46], TAR: RGB = [0.12, 0.12, 0.122], PAINT: RGB = [0.62, 0.62, 0.6], DARK: RGB = [0.03, 0.032, 0.036], STEEL: RGB = [0.3, 0.31, 0.32];
const TURN = -0.258, C = Math.cos(TURN), S = Math.sin(TURN), PITCH = 2.7, MODULE = 16.4;
const world = (o: P2, u: number, v: number): P2 => [o[0] + u * C - v * S, o[1] + u * S + v * C];
export function within(o: readonly P2[], x: number, z: number): boolean {
  let hit = false; for (let i = 0, j = o.length - 1; i < o.length; j = i++) { const [ax, az] = o[i]!, [bx, bz] = o[j]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit; } return hit;
}
/** Stair and lift towers at the terminal side, where people walk over to the kerb. */
const STAIRS: readonly P2[] = [[232, 652], [345, 622], [462, 591]];
export const PLAZA_STAIRS: readonly P2[][] = STAIRS.map((o) => ([[-5.2, -3.7], [5.2, -3.7], [5.2, 3.7], [-5.2, 3.7]] as const).map(([u, v]) => world(o, u, v)));
const taken = (x: number, z: number): boolean => STAIRS.some(([a, b]) => Math.hypot(x - a, z - b) < 8.5) || WELLS.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 5.4; });

/** Every parking space of one level: its middle, in rows two deep with a lane between. */
function spaces(outline: readonly P2[], from: P2, wide: number, deep: number): P2[] {
  const edge = outset(outline, -4), out: P2[] = [];
  for (let m = 0; m * MODULE < wide; m++) for (const k of [2.6, MODULE - 2.6]) for (let v = PITCH / 2; v < deep; v += PITCH) { const p = world(from, m * MODULE + k, v); if (within(edge, ...p) && !taken(...p)) out.push(p); }
  return out;
}
const DECK_SPACES = spaces(PLAZA, [200, 657], 330, 160), OPEN_SPACES = spaces(OPEN, [509, 584], 100, 90);
/** A share of the spaces taken: fuller toward the terminal, as people park. */
export function plazaCars(): ParkedCar[] {
  const fill = (places: readonly P2[], y: number, full: number, seed: number) => { const n = park([{ x: 0, z: 0, y, bays: places.length, rows: 1, pitch: 1, row: 1, full }], seed); return n.map((c) => { const [x, z] = places[Math.floor(c.x)]!; return { ...c, x, z, h: TURN + (c.h > 0 ? 0 : Math.PI) }; }); };
  return [...fill(DECK_SPACES, DECK, 0.52, 4211), ...fill(OPEN_SPACES, GROUND, 0.8, 917)];
}
export function plaza(): Group {
  const b = new Builder(), c = new Builder(); c.tag = 0;
  sweep(b, PLAZA, [0, -2], [{ out: 0, y: PLAZA_TOP, skin: 'deck', colour: [0.55, 0.54, 0.5] }, { out: -0.3, y: PLAZA_TOP, skin: 'plain', colour: CONCRETE }, { out: -0.3, y: DECK, skin: 'plain', colour: CONCRETE }], 0);
  lid(b, outset(PLAZA, -0.3), DECK, [0.34, 0.335, 0.32], 'plain');
  sweep(b, OPEN, [0, -2], [{ out: 0, y: GROUND, skin: 'plain', colour: CONCRETE }], 0); lid(b, OPEN, GROUND, TAR, 'plain');
  for (const [x, z] of STAIRS) { b.tag = skin('office'); b.box(x, DECK, z, 9, 5.2, 6, CONCRETE, TURN); b.tag = skin('plain'); b.box(x, DECK + 5.2, z, 10.4, 0.35, 7.4, PAINT, TURN); }
  const line = ([x, z]: P2, y: number) => { for (const s of [-1, 1]) c.box(x - S * s * (PITCH / 2), y, z + C * s * (PITCH / 2), 5, 0.03, 0.11, PAINT, TURN); };
  for (const p of DECK_SPACES) line(p, DECK); for (const p of OPEN_SPACES) line(p, GROUND);
  for (const [a, d] of WELLS) { const L = Math.hypot(d[0] - a[0], d[1] - a[1]), h = Math.atan2(d[1] - a[1], d[0] - a[0]), x = (a[0] + d[0]) / 2, z = (a[1] + d[1]) / 2; c.box(x, DECK, z, L, 1.1, 4.6, CONCRETE, h); c.box(x, DECK + 1.1, z, L - 0.5, 0.03, 4.1, DARK, h); }
  // lamps down the middle of every other lane
  for (let u = 24; u < 300; u += MODULE * 2) for (const v of [28, 66]) { const [x, z] = world([200, 657], u, v); if (!within(outset(PLAZA, -6), x, z)) continue; c.tube(x, DECK, z, 0.11, 7, STEEL, 0.08, 6); c.box(x, DECK + 7, z, 2.6, 0.12, 0.4, STEEL, TURN); }
  const top = new Mesh(b.build(), facade()), paint = new Mesh(c.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { key: 'plain-worn', color: 'diffuseColor.rgb *= .85 + .28 * texture2D(uNoise, (vWorld.xz + vWorld.y) / 7.).b;' }));
  top.castShadow = top.receiveShadow = paint.castShadow = paint.receiveShadow = true;
  return new Group().add(top, paint);
}
