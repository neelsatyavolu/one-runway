// In front of Terminal 1: the departures kerb with its canopies, footbridges to the car park, lamps and
// signs. Beside it: the site where the terminal's next wing is going up. In front of Terminal 2: the
// long white sails over its kerb.
import { clearOfWings, paved } from './clear.ts';
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { P2 } from '../sim/geom.ts';
import { type ParkedCar, park } from './cars.ts';
import { bars, facade, lid, skin, sweep } from './facade.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

const WHITE: RGB = [0.72, 0.72, 0.7], CONCRETE: RGB = [0.5, 0.49, 0.46], STEEL: RGB = [0.3, 0.31, 0.32], RUST: RGB = [0.26, 0.11, 0.06], YELLOW: RGB = [0.72, 0.42, 0.03], DIRT: RGB = [0.33, 0.25, 0.17], DARK: RGB = [0.05, 0.05, 0.055];
const slab = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

function kerb(b: Builder): void {
  // the raised pavement beside the departures road, joined to the hall by short decks
  const deck = (o: P2[]) => { sweep(b, o, [0, 4.9], [{ out: 0, y: 6, skin: 'panel', colour: CONCRETE }], 0); lid(b, o, 6, [0.42, 0.385, 0.34], 'paving'); };
  deck(slab(946, 398, 1192, 414.6)); for (const x of [975, 1030, 1105, 1160]) deck(slab(x - 6, 368.6, x + 6, 398.2));
  b.tag = skin('plain');
  for (let x = 952; x <= 1188; x += 19.6) for (const z of [401, 412]) b.tube(x, 0, z, 0.6, 4.9, CONCRETE, 0.6, 12);
  for (const z of [398.2]) for (let x = 947; x < 1192; x += 2) { if ([975, 1030, 1105, 1160].some((c) => Math.abs(x - c) < 6.6)) continue; b.box(x, 6, z, 2, 1.05, 0.06, [0.12, 0.17, 0.18]); b.box(x, 7.05, z, 2, 0.06, 0.12, STEEL); }
  // canopy on slim columns
  for (let x = 955; x <= 1185; x += 11.5) { b.tube(x, 6, 406, 0.17, 4.3, WHITE, 0.17, 8); b.box(x, 10.1, 406, 0.22, 0.3, 12, WHITE); }
  b.box(1070, 10.4, 406, 242, 0.22, 13, WHITE); b.tag = skin('soffit'); b.box(1070, 10.32, 406, 241.6, 0.08, 12.6, [0.46, 0.33, 0.2]);
}
/** A glazed bridge on white trusses, high over both roads, into the car park's upper deck. */
function footbridge(b: Builder, x: number): void {
  const z0 = 368, z1 = 509, y = 11.6, o = slab(x - 3.4, z0, x + 3.4, z1);
  sweep(b, o, [0, y - 0.7], [{ out: 0.15, y, skin: 'panel', colour: WHITE }, { out: 0, y, skin: 'plain', colour: WHITE }, { out: 0, y: y + 3.2, skin: 'office', colour: WHITE }, { out: 0.5, y: y + 3.2, skin: 'plain', colour: WHITE }, { out: 0.5, y: y + 3.6, skin: 'plain', colour: WHITE }], y);
  lid(b, slab(x - 3.9, z0, x + 3.9, z1), y + 3.6, WHITE); b.tag = skin('plain');
  bars(b, o, 4.4, 0.15, y, y + 3.2, 0.16, 0.2, WHITE);
  for (const z of [392, 440, 462, 490]) { b.tube(x, 0, z, 0.8, y - 1.6, CONCRETE, 0.8, 14); b.box(x, y - 1.7, z, 6, 1, 1.4, CONCRETE); }
}
/** Terminal 1's next wing: footings, steel, cranes and everything lying about. */
function site(b: Builder): void {
  b.tag = skin('plain'); const beam = (a: Vector3, c: Vector3, w: number, colour: RGB) => { const m = a.clone().add(c).multiplyScalar(0.5), h = Math.atan2(c.z - a.z, c.x - a.x); if (Math.abs(a.y - c.y) < 0.1) b.box(m.x, m.y - w / 2, m.z, a.distanceTo(c), w, w * 0.6, colour, h); };
  // steel: finished bays by the terminal, thinning toward the west
  for (let i = 0; i < 16; i++) { const x = 934 - i * 12; for (let j = 0; j < 5; j++) {
    const z = 283 + j * 14.5, top = i < 7 ? 15 : i < 11 ? (j < 3 ? 15 : 5) : 5; if (i > 13 && j % 2) continue;
    b.box(x, 0, z, 0.42, i > 13 ? 1.2 : top, 0.42, i > 13 ? [0.42, 0.24, 0.16] : RUST); if (i > 13) continue;
    for (const y of [5, 10, 15]) { if (y > top) continue; if (i && i < 14 && !(i === 7 && y > 5 && j > 2)) beam(new Vector3(x, y, z), new Vector3(x + 12, y, z), 0.5, RUST); if (j && !(i > 6 && y > 5 && j > 2)) beam(new Vector3(x, y, z), new Vector3(x, y, z - 14.5), 0.45, RUST); }
  } }
  b.box(886, 5.05, 312, 96, 0.22, 58, [0.42, 0.42, 0.4]); b.box(904, 10.05, 312, 60, 0.22, 58, [0.42, 0.42, 0.4]); b.box(910, 15.05, 312, 48, 0.2, 58, [0.5, 0.51, 0.52]);
  for (let i = 0; i < 40; i++) b.box(862 + i * 1.9, 5.3, 341.2, 0.06, 1.1, 0.06, YELLOW); b.box(900, 6.3, 341.2, 76, 0.06, 0.06, YELLOW);
  // footings, spoil heaps, pipes, containers, offices
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) b.box(722 - i * 12, 0, 290 + j * 14.5, 2.6, 0.6, 2.6, [0.5, 0.49, 0.46]);
  for (const [x, z, r, h] of [[640, 250, 15, 5], [668, 244, 11, 4], [612, 262, 9, 3.2], [742, 240, 8, 2.6]] as const) b.tube(x, -0.2, z, r, h, DIRT, r * 0.18, 14);
  for (let i = 0; i < 5; i++) { b.box(596 + (i % 3) * 7.2, (i > 2 ? 2.6 : 0) + 0.1, 330, 6.1, 2.55, 2.44, ([[0.12, 0.2, 0.32], [0.42, 0.13, 0.08], [0.5, 0.5, 0.48]] as RGB[])[i % 3]!); } for (let i = 0; i < 4; i++) { b.box(570, 0.4, 250 + i * 13, 3.4, 2.7, 12, WHITE); b.box(568.25, 1.4, 250 + i * 13, 0.06, 1, 7, DARK); }
  for (let i = 0; i < 9; i++) b.box(780 + (i % 3) * 0.7, 0.2 + Math.floor(i / 3) * 0.5, 252, 0.45, 0.45, 13, RUST);
  // the fence, screened in green
  for (const [x0, z0, x1, z1] of [[556, 226, 926, 226], [556, 226, 556, 352], [556, 352, 936, 352], [926, 226, 926, 278]] as const) { const L = Math.hypot(x1 - x0, z1 - z0), h = Math.atan2(z1 - z0, x1 - x0); b.box((x0 + x1) / 2, 0.15, (z0 + z1) / 2, L, 1.9, 0.05, [0.05, 0.12, 0.09], h); for (let d = 0; d <= L; d += 3) b.box(x0 + ((x1 - x0) * d) / L, 0, z0 + ((z1 - z0) * d) / L, 0.07, 2.2, 0.07, STEEL); }
  crawler(b, 790, 262, 0.5, 40); crawler(b, 684, 318, -0.7, 34); digger(b, 655, 268, 2.4); digger(b, 702, 262, 0.4); digger(b, 628, 300, 5);
}
function lattice(b: Builder, a: Vector3, c: Vector3, w: number, colour: RGB): void {
  const along = c.clone().sub(a), L = along.length(), u = along.normalize(), side = new Vector3(-u.z, 0, u.x).normalize(), up = side.clone().cross(u), n = Math.round(L / 2);
  const bar = (p: Vector3, q: Vector3, r: number) => { const d = q.clone().sub(p), s = new Vector3(-d.z, 0, d.x); if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize().multiplyScalar(r); const t = s.clone().cross(d).normalize().multiplyScalar(r); for (const o of [s, t]) for (const f of [1, -1]) { const m = o.clone().multiplyScalar(f), nrm = (o === s ? t : s).clone().normalize().multiplyScalar(f); b.quad(p.clone().sub(m), q.clone().sub(m), q.clone().add(m), p.clone().add(m), nrm, colour, [0, 0, 0, 1, 1, 1, 1, 0]); } };
  const at = (k: number, s: number, t: number) => { const f = k / n, r = w * Math.min(1, Math.min(f, 1 - f) * 6 + 0.25); return a.clone().addScaledVector(u, L * f).addScaledVector(side, s * r).addScaledVector(up, t * r); }, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (let k = 0; k < n; k++) C.forEach(([s, t], i) => { bar(at(k, s, t), at(k + 1, s, t), 0.07); const [s2, t2] = C[(i + 1) % 4]!; bar(k % 2 ? at(k, s, t) : at(k + 1, s, t), k % 2 ? at(k + 1, s2, t2) : at(k, s2, t2), 0.04); });
}
/** A crawler crane with its lattice boom up. */
function crawler(b: Builder, x: number, z: number, h: number, long: number): void {
  const c = Math.cos(h), s = Math.sin(h), at = (f: number, y: number, r: number) => new Vector3(x + c * f - s * r, y, z + s * f + c * r), box = (f: number, y: number, r: number, l: number, high: number, w: number, k: RGB) => { const p = at(f, y, r); b.box(p.x, y, p.z, l, high, w, k, h); };
  for (const r of [-2.6, 2.6]) box(0, 0, r, 8, 1.3, 1.1, DARK); box(0, 1.1, 0, 3, 0.5, 5, STEEL); box(-1.5, 1.6, 0, 7.5, 2, 3.2, YELLOW); box(-5.4, 1.6, 0, 1.6, 2.6, 4.4, DARK); box(2.6, 1.7, -2, 2, 2.2, 1.2, WHITE); box(3.1, 2.4, -2, 1.05, 1.2, 1.24, DARK);
  const foot = at(2, 2.4, 0), tip = at(2 + long * 0.34, long * 0.94, 0), mast = at(-4, 11, 0); lattice(b, foot, tip, 0.75, YELLOW); lattice(b, at(-1, 3.4, 0), mast, 0.35, YELLOW);
  const rope = (p: Vector3, q: Vector3) => { const w = new Vector3(0.05, 0, 0.05); b.quad(p.clone().sub(w), q.clone().sub(w), q.clone().add(w), p.clone().add(w), new Vector3(c, 0, s), DARK, [0, 0, 0, 1, 1, 1, 1, 0]); b.quad(p.clone().add(w), q.clone().add(w), q.clone().sub(w), p.clone().sub(w), new Vector3(-c, 0, -s), DARK, [0, 0, 0, 1, 1, 1, 1, 0]); };
  rope(mast, tip); rope(mast, at(-5.4, 4, 0)); const hook = tip.clone().setY(long * 0.42); rope(tip, hook); b.box(hook.x, hook.y - 1, hook.z, 0.5, 1.1, 0.5, YELLOW, h); b.box(hook.x, hook.y - 3, hook.z, 6, 0.5, 0.4, RUST, h + 0.6); rope(hook, hook.clone().setY(hook.y - 2.6));
}
function digger(b: Builder, x: number, z: number, h: number): void {
  const c = Math.cos(h), s = Math.sin(h), box = (f: number, y: number, r: number, l: number, high: number, w: number, k: RGB) => b.box(x + c * f - s * r, y, z + s * f + c * r, l, high, w, k, h);
  for (const r of [-1.2, 1.2]) box(0, 0, r, 4.2, 0.9, 0.6, DARK); box(-0.5, 1, 0, 3.6, 1.3, 2.6, YELLOW); box(0.7, 1.2, -0.8, 1.5, 1.7, 1, DARK); box(0.7, 2.9, -0.8, 1.6, 0.1, 1.1, YELLOW);
  for (let i = 0; i < 8; i++) { box(1.6 + i * 0.45, 1.8 + i * 0.36, 0.4, 0.62, 0.5, 0.4, YELLOW); box(5.1 + i * 0.12, 4.3 - i * 0.46, 0.4, 0.42, 0.55, 0.34, YELLOW); } box(6, 0.1, 0.4, 0.9, 0.9, 1.1, STEEL);
}
/** The longer axis of a four-cornered plan: its middle, heading, length and width. */
function spine(p: readonly number[]): { x: number; z: number; h: number; long: number; wide: number } {
  const q = [0, 1, 2, 3].map((i) => new Vector3(p[i * 2]!, 0, p[i * 2 + 1]!)), a = q[0]!.distanceTo(q[1]!), b = q[1]!.distanceTo(q[2]!), [u, v] = a > b ? [q[0]!, q[1]!] : [q[1]!, q[2]!];
  return { x: q.reduce((n, k) => n + k.x, 0) / 4, z: q.reduce((n, k) => n + k.z, 0) / 4, h: Math.atan2(v.z - u.z, v.x - u.x), long: Math.max(a, b), wide: Math.min(a, b) };
}
/** White sails on masts over a kerb, each a stretched saddle. */
function sails(b: Builder, plan: readonly number[]): void {
  const m = spine(plan), n = Math.max(1, Math.round(m.long / 15)), w = m.long / n, dx = Math.cos(m.h), dz = Math.sin(m.h), wide = Math.max(9, m.wide);
  for (let i = 0; i < n; i++) {
    const at = (u: number, v: number) => { const a = (i + u) * w - m.long / 2, y = 12.4 + 2.4 * (2 * u - 1) ** 2 - 1.5 * (2 * v - 1) ** 2, r = (v - 0.5) * wide * (1 - 0.18 * Math.sin(Math.PI * u)); return new Vector3(m.x + dx * a - dz * r, y, m.z + dz * a + dx * r); }, K = 6;
    for (let p = 0; p < K; p++) for (let q = 0; q < K; q++) { const v = [at(p / K, q / K), at(p / K, (q + 1) / K), at((p + 1) / K, (q + 1) / K), at((p + 1) / K, q / K)] as const, f = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize(); b.quad(v[0], v[1], v[2], v[3], f, WHITE, [0, 0, 0, 1, 1, 1, 1, 0]); b.quad(v[3], v[2], v[1], v[0], f.clone().negate(), WHITE, [0, 0, 0, 1, 1, 1, 1, 0]); }
    const e = at(0, 0.5); b.tube(e.x, 0, e.z, 0.3, 16.5, WHITE, 0.2, 10);
  }
}
export interface Plan { p: readonly number[]; h: number }
/** Roofs on posts in front of Terminal 2: solar carports in rows, and the sails over the kerb. */
export const openRoof = (t: Plan): 'solar' | 'sail' | null => {
  if (t.p.length !== 8) return null; const m = spine(t.p); if (m.x < -200 || m.x > 150 || m.z < 630 || m.z > 745) return null;
  return m.z < 658 && m.long > 20 && Math.abs(Math.sin(m.h)) < 0.5 ? 'sail' : m.wide < 22 && m.long > 30 ? 'solar' : null;
};
function carport(b: Builder, plan: readonly number[]): void {
  const m = spine(plan), dx = Math.cos(m.h), dz = Math.sin(m.h), wide = Math.min(13, m.wide * 0.8), n = Math.round(m.long / 9), y = 4.6;
  b.box(m.x, y, m.z, m.long, 0.25, wide, [0.5, 0.51, 0.52], m.h);
  for (let i = 0; i < Math.floor(m.long / 2.1); i++) for (const s of [-1, 1]) for (const r of [0.25, 0.75]) { const a = (i + 0.5) * 2.1 - m.long / 2, q = s * r * wide * 0.5; b.box(m.x + dx * a - dz * q, y + 0.27, m.z + dz * a + dx * q, 2.02, 0.05, wide * 0.24, i % 5 ? [0.018, 0.035, 0.08] : [0.025, 0.045, 0.095], m.h); }
  for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * (m.long - 2); b.box(m.x + dx * a, 0, m.z + dz * a, 0.4, y, 0.3, WHITE, m.h); b.box(m.x + dx * a, y - 0.35, m.z + dz * a, 0.25, 0.35, wide * 0.9, WHITE, m.h); }
}
/** Cars in two rows under each solar roof. */
export function underRoofs(plans: readonly Plan[]): ParkedCar[] {
  return plans.filter((t) => openRoof(t) === 'solar').flatMap((t, n) => { const m = spine(t.p), dx = Math.cos(m.h), dz = Math.sin(m.h), bays = Math.floor(m.long / 2.7); return park([{ x: 0, z: 0, y: 0, bays, rows: 2, pitch: 2.7, row: 1, full: 0.8 }], n * 991 + 5).map((c) => { const a = c.x - m.long / 2, q = c.z ? 3.1 : -3.1; return { ...c, x: m.x + dx * a - dz * q, z: m.z + dz * a + dx * q, h: m.h + c.h }; }); });
}
/** Street lamps beside Terminal 1's roads. */
export const LANDSIDE_LAMPS: readonly P2[] = Array.from({ length: 22 }, (_, i) => [690 + i * 38, i % 2 ? 388 : 462] as const);

export function landside(plans: readonly Plan[]): Group {
  const b = new Builder(); kerb(b); for (const x of [1000, 1135]) footbridge(b, x);
  const c = new Builder(); site(c); for (const t of plans) { const kind = openRoof(t); if (kind === 'sail') sails(c, t.p); else if (kind === 'solar') carport(c, t.p); } for (const [x, z] of LANDSIDE_LAMPS) { c.tube(x, 0, z, 0.12, 9.5, STEEL, 0.07, 8); c.box(x, 9.4, z, 0.35, 0.14, 2.6, STEEL); }
  const front = new Mesh(b.build(), facade()), rest = new Mesh(c.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { key: 'plain-worn', color: 'diffuseColor.rgb *= .85 + .28 * texture2D(uNoise, (vWorld.xz + vWorld.y) / 7.).b;' }));
  for (const m of [front, rest]) m.castShadow = m.receiveShadow = true;
  return new Group().add(front, rest);
}
/** Date palms in rows, kerb side and along the roads: x, y, z. */
const ROWS: readonly number[] = [
  ...Array.from({ length: 21 }, (_, i) => [948 + i * 12, 0, 384 + (i % 2) * 7]).filter(([x]) => ![975, 1030, 1105, 1160, 1000, 1135].some((q) => Math.abs(q - x!) < 7.5)).flat(),
  ...Array.from({ length: 40 }, (_, i) => [700 + i * 21, 0, 398 + 3 * Math.sin(i * 2.1)]).filter(([x]) => x! < 930 || x! > 1330).flat(), ...Array.from({ length: 26 }, (_, i) => [690 + i * 20, 0, 446 + 4 * Math.sin(i * 1.7)]).filter(([x]) => x! < 990 || x! > 1010).flat(),
];
export const PALMS: readonly number[] = Array.from({ length: ROWS.length / 3 }, (_, i) => ROWS.slice(i * 3, i * 3 + 3)).filter(([x, , z]) => clearOfWings(x!, z!) && !paved(x!, z!)).flat();
