// The ground round the control tower, north of the runway: fuel tanks, sheds, the perimeter road and its
// fence, parked trucks, and a windsock. It fills the front of the tower's view.
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { EDGES } from '../sim/network.ts';
import type { Lot } from './cars.ts';
import type { Road } from './roads.ts';
import { facade, lid, skin, sweep } from './facade.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

const WHITE: RGB = [0.66, 0.66, 0.64], STEEL: RGB = [0.33, 0.34, 0.35], CONCRETE: RGB = [0.42, 0.41, 0.385];
const road = (n: number, one: boolean, ...pts: [number, number][]): Road => ({ p: pts.flatMap(([x, z]) => [x, z, 0]), n, one, v: 9 });
export const YARD_ROADS: readonly Road[] = [
  road(1, false, [1300, -262], [1322, -240], [1360, -234], [1500, -234], [1700, -234], [1742, -234], [1764, -238], [1773, -248], [1774, -263]),
  road(1, false, [1424, -234], [1424, -262], [1430, -284], [1448, -300], [1470, -304]), road(1, false, [1640, -234], [1640, -262], [1632, -284], [1612, -300], [1576, -304]), road(1, false, [1552, -308], [1552, -322], [1552, -338]),
];
export const YARD_LOTS: readonly Lot[] = [{ x: 1464, z: -281, y: 0, bays: 19, rows: 1, pitch: 2.8, row: 17, full: 0.85 }, { x: 1672, z: -262, y: 0, bays: 22, rows: 1, pitch: 2.8, row: 17, full: 0.6 },
  { x: 1544.6, z: -401, y: 0, bays: 22, rows: 1, pitch: 2.8, row: 17, full: 0.7, turned: true }, { x: 1559.4, z: -401, y: 0, bays: 22, rows: 1, pitch: 2.8, row: 17, full: 0.55, turned: true }];
const TANKS: readonly [number, number, number][] = [[1355, -395, 13], [1346, -362, 13], [1332, -334, 11], [1338, -314, 11], [1313, -300, 11]];

/** One tank: ribbed shell, domed roof, rail and a stair round it. */
function tank(b: Builder, x: number, z: number, r: number): void {
  const h = 11; b.tube(x, -0.5, z, r + 0.5, 0.9, CONCRETE, r + 0.5, 36); b.tube(x, 0.3, z, r, h, WHITE, r, 40); b.tube(x, h + 0.3, z, r + 0.1, 0.25, STEEL, r + 0.1, 40); b.tube(x, h + 0.5, z, r, 1.1, WHITE, r * 0.12, 40);
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 1.1, y = 0.3 + (i / 32) * h; b.box(x + Math.cos(a) * (r + 0.45), y, z + Math.sin(a) * (r + 0.45), 0.8, 0.08, 1.4, STEEL, a); b.box(x + Math.cos(a) * (r + 0.85), y, z + Math.sin(a) * (r + 0.85), 0.05, 1.1, 0.05, [0.7, 0.5, 0.06], a); }
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; b.box(x + Math.cos(a) * (r - 0.1), h + 0.5, z + Math.sin(a) * (r - 0.1), 0.05, 1.05, 0.05, STEEL, a); b.box(x + Math.cos(a) * (r - 0.1), h + 1.5, z + Math.sin(a) * (r - 0.1), 0.05, 0.05, (Math.PI * 2 * r) / 40, STEEL, a); }
}
function shed(b: Builder, x0: number, z0: number, x1: number, z1: number, h: number): void {
  const o = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const;
  sweep(b, o, [0, -0.3], [{ out: 0, y: 1.2, skin: 'panel', colour: CONCRETE }, { out: 0, y: h, skin: 'hangar', colour: WHITE }, { out: 0.25, y: h, skin: 'plain', colour: STEEL }, { out: 0.25, y: h + 0.35, skin: 'plain', colour: STEEL }], 0); lid(b, o, h + 0.3, WHITE);
  b.tag = skin('plain'); for (let i = 0; i < 4; i++) b.box(x0 + ((x1 - x0) * (i + 0.6)) / 4.4, h + 0.3, (z0 + z1) / 2, 2.4, 1.2, 1.8, STEEL);
}
/** Planted ground round the tower: clear of its base, the car parks and the roads. */
export const TOWER_BEDS = [1436, -424, 1600, -250] as const;
export const towerBed = (x: number, z: number): boolean => ![[1458, -396, 1536, -340], [1534, -410, 1570, -334], [1452, -311, 1594, -272], [1390, -347, 1443, -301]].some(([x0, z0, x1, z1]) => x > x0! && x < x1! && z > z0! && z < z1!);
/** Taxiway F runs through here to the north ramp. */
export const offTaxiways = (x: number, z: number, gap = 27): boolean => EDGES.every((e) => e.points.every(([ax, az], i) => { const b = e.points[i + 1]; if (!b) return true; const [dx, dz] = [b[0] - ax, b[1] - az], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) > gap; }));
export function yard(): Group {
  const b = new Builder(), c = new Builder(); c.tag = 0;
  shed(b, 1393, -344, 1440, -304, 8); shed(b, 1313, -270, 1346, -250, 5.5); shed(b, 1762, -282, 1806, -258, 7);
  for (const t of TANKS) tank(c, ...t);
  // wall round the tanks, pipes along it
  c.box(1372, 0, -345, 0.3, 1.4, 118, CONCRETE); for (let i = 0; i < 3; i++) c.box(1368 - i * 0.6, 0.5, -345, 0.28, 0.28, 112, i ? WHITE : [0.6, 0.4, 0.06]);
  // chain-link along the outside of the road: posts and rails, no solid panels, so it never blocks a view
  for (let x = 1330; x <= 2060; x += 3) if (Math.abs(x - 1424) > 5 && Math.abs(x - 1640) > 5 && offTaxiways(x, -243)) { c.box(x, 0, -243, 0.07, 2.3, 0.07, STEEL); c.box(x + 1.5, 2.25, -243, 3, 0.05, 0.05, STEEL); }
  // stores, concrete barriers, light carts, a box or two
  for (let i = 0; i < 6; i++) c.box(1830 + (i % 3) * 3, i > 2 ? 2.65 : 0.05, -270, 2.44, 2.55, 6.1, ([[0.36, 0.12, 0.08], [0.1, 0.17, 0.28], [0.44, 0.44, 0.42]] as RGB[])[(i * 2) % 3]!);
  for (let i = 0; i < 14; i++) if (offTaxiways(1862 + i * 3.3, -262)) c.box(1862 + i * 3.3, 0, -262, 3, 0.85, 0.6, CONCRETE); for (let i = 0; i < 9; i++) c.box(1700 + i * 1.6, 0, -278, 1.2, 0.5 + 0.45 * (i % 3), 1.2, [0.26, 0.18, 0.1]);
  // windsock beside the runway
  c.tube(1585, 0, -226, 0.09, 6.5, WHITE, 0.07, 8); for (let i = 0; i < 6; i++) c.box(1585.5 + i * 0.6, 6 - i * 0.05, -226, 0.6, 0.85 - i * 0.09, 0.85 - i * 0.09, i % 2 ? WHITE : [0.75, 0.2, 0.03]);
  const m = new Mesh(b.build(), facade()), n = new Mesh(c.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key: 'yard', color: 'diffuseColor.rgb *= .8 + .35 * texture2D(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * .3) / 9.).b;' }));
  for (const k of [m, n]) k.castShadow = k.receiveShadow = true;
  return new Group().add(m, n);
}
