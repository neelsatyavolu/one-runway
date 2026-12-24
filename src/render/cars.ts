// Traffic on the real roads around the airport. Each car keeps to one lane of one road and starts again at its end.
import { type BufferGeometry, Group } from 'three';
import { CarLights } from './carLights.ts';
import { Contacts } from './contact.ts';
import { type Road, midline } from './roads.ts';
import { inside } from './scatter.ts';
import type { Kind } from './vehicles/builds.ts';
import { car } from './vehicles/carModel.ts';
import { Set3, tint, unlit } from './vehicles/fleet.ts';
import { HEAVY, van } from './vehicles/heavyModels.ts';
import { GLASS, LAMP, type Shape, TAIL, createShape } from './vehicles/solid.ts';

interface Lane { xs: Float32Array; ys: Float32Array; zs: Float32Array; ss: Float32Array; length: number; v: number }
interface Car { lane: Lane; s: number; v: number; i: number; kind: Kind; colour: readonly number[] }
/** In the shares they are sold in: a quarter white, a fifth each black and grey, silver, and a few in colour. */
export const PAINT = [0xf0f0ee, 0xf0f0ee, 0xe6e6e2, 0xd8dadb, 0x16181a, 0x16181a, 0x1c1e21, 0x3c4045, 0x52565b, 0x6b7075, 0x9ea2a6, 0xb9bcc0, 0xa9adb1, 0x1c3557, 0x2f4a68, 0x7d1414, 0x35403c];

function lanes(roads: readonly Road[], height: (x: number, z: number) => number): Lane[] {
  const out: Lane[] = [];
  for (const r of roads) for (const way of r.one ? [1] : [1, -1]) for (let k = 0; k < r.n; k++) {
    const pts = [...midline(r, 10)];
    if (way < 0) pts.reverse();
    // keep right: one-way roads spread about their middle
    const off = (r.one ? k - (r.n - 1) / 2 : k + 0.5) * 3.5, n = pts.length; if (n < 3) continue;
    const l: Lane = { xs: new Float32Array(n), ys: new Float32Array(n), zs: new Float32Array(n), ss: new Float32Array(n), length: 0, v: r.v };
    pts.forEach(([x, z, up], i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; l.xs[i] = x - ((b[1] - a[1]) / L) * off; l.zs[i] = z + ((b[0] - a[0]) / L) * off; l.ys[i] = Math.max(height(x, z), -3.4) + up; if (i) l.ss[i] = l.ss[i - 1]! + Math.hypot(l.xs[i]! - l.xs[i - 1]!, l.zs[i]! - l.zs[i - 1]!); });
    l.length = l.ss[n - 1]!; out.push(l);
  }
  return out;
}
/** Every car has one plain shape for far off and, near the camera, the full model of its kind. */
const KINDS: Record<Kind, { build: (s: Shape) => void; share: number }> = {
  sedan: { build: (s) => car(s, 'sedan'), share: 36 }, suv: { build: (s) => car(s, 'suv'), share: 34 }, hatch: { build: (s) => car(s, 'hatch'), share: 11 }, pickup: { build: (s) => car(s, 'pickup'), share: 9 },
  van: { build: (s) => van(s), share: 6 }, bus: { build: HEAVY.bus, share: 2 }, truck: { build: HEAVY.truck, share: 2 }, semi: { build: HEAVY.semi, share: 0 },
};
const BIG: ReadonlySet<Kind> = new Set<Kind>(['bus', 'truck']);
const NAMES = Object.keys(KINDS) as Kind[], NEAR = 420, MOST_NEAR = 140;
export function plain(): BufferGeometry {
  const s = createShape(); s.hull([[2.25, 0.62], [2.1, 0.8], [1.1, 0.95], [-1.9, 0.98], [-2.25, 0.8]], 0.3, 0.84, 0.92, null); s.cabin([-1.75, 1.15], [-1.1, 0.35], [0.95, 1.46], [0.84, 0.66], GLASS);
  for (const z of [[-0.75, -0.4], [0.4, 0.75]] as [number, number][]) { s.box([2.18, 2.28], [0.55, 0.72], z, LAMP); s.box([-2.28, -2.18], [0.65, 0.82], z, TAIL); }
  for (const x of [-1.38, 1.38]) s.box([x - 0.32, x + 0.32], [0, 0.6], [-0.86, 0.86], GLASS); return s.build(); // dark wheels, so it stands on something
}
/** The same car from far off: a body, and glass under a painted roof. */
export function block(): BufferGeometry {
  const s = createShape(); s.box([-2.25, 2.2], [0.25, 0.9], [-0.92, 0.92], null); s.cabin([-1.75, 1.15], [-1.1, 0.35], [0.9, 1.46], [0.84, 0.66], GLASS); return s.build();
}
/** Parked cars near each other, passed over together when out of view. */
interface Row { x: number; y: number; z: number; r: number; cars: ParkedCar[] }
function rowsOf(cars: readonly ParkedCar[]): Row[] {
  const cells = new Map<string, ParkedCar[]>(); for (const c of cars) { const k = `${Math.floor(c.x / 60)} ${Math.floor(c.z / 60)}`, l = cells.get(k); if (l) l.push(c); else cells.set(k, [c]); }
  return [...cells.values()].map((l) => { const mid = (k: 'x' | 'y' | 'z') => l.reduce((s, c) => s + c[k], 0) / l.length, x = mid('x'), y = mid('y'), z = mid('z'); return { x, y, z, r: 30 + Math.max(...l.map((c) => Math.hypot(c.x - x, c.y - y, c.z - z))), cars: l }; });
}
export class Cars {
  readonly group = new Group(); private readonly cars: Car[] = []; private readonly far: Set3; private readonly mid: Set3; private readonly near = new Map<Kind, Set3>(); private readonly rows: readonly Row[]; private readonly lights: CarLights; private reach = NEAR; private readonly under = new Contacts(MOST_NEAR * 6);
  constructor(roads: readonly Road[], height: (x: number, z: number) => number, share: number, parked: readonly ParkedCar[]) {
    this.rows = rowsOf(parked.map((p) => ({ ...p, colour: unlit(p.colour) })));
    const all = lanes(roads, height); let seed = 5; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const total = NAMES.reduce((n, k) => n + KINDS[k].share, 0), pick = (): Kind => { let r = next() * total; return NAMES.find((k) => (r -= KINDS[k].share) < 0) ?? 'sedan'; };
    for (const lane of all) for (let s = next() * 90; s < lane.length; s += (40 + next() * 150) / share * (lane.v > 20 ? 1 : 1.25)) this.cars.push({ lane, s, v: lane.v * (0.88 + next() * 0.24), i: 0, kind: pick(), colour: tint(PAINT[Math.floor(next() * PAINT.length)]!) });
    this.lights = new CarLights(this.cars.length); this.group.add(this.lights.group, this.under.mesh);
    this.far = new Set3(block(), this.cars.length + parked.length, false); this.mid = new Set3(plain(), this.cars.length + parked.length, false); this.group.add(this.far.mesh, this.mid.mesh);
    for (const k of NAMES) if (KINDS[k].share) { const s = createShape(); KINDS[k].build(s); const set = new Set3(s.build(), MOST_NEAR); this.near.set(k, set); this.group.add(set.mesh); }
  }
  private view = '';
  get count(): number { return this.cars.length; }
  update(dt: number, eye: { x: number; y: number; z: number }, pixels: number, ratio: number, planes: readonly number[][]): void {
    const lit = this.lights.begin(pixels, ratio);
    // it settles between nearly full and roomy, so nothing flickers. When the full models run out, only the nearer cars get one: it is never the car in front of you that goes without
    const sets = [...this.near.values()]; if (sets.some((s) => s.full)) this.reach *= 0.95; else if (sets.every((s) => s.roomy)) this.reach = Math.min(NEAR, this.reach * 1.01);
    const near = this.reach ** 2, every = [this.far, this.mid, this.under, ...sets]; const blocks = (1.5 * pixels / 9) ** 2, specks = (3.5 * pixels) ** 2;
    /** False when it is out of view. */
    const show = (kind: Kind, colour: readonly number[], x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean => {
      const d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2; if (d > specks || !inside(planes, x, y, z, d < near ? 30 : 6)) return d > specks && inside(planes, x, y, z, 6);
      const set = this.near.get(kind)!, close = d < near && !set.full; (close ? set : d < blocks ? this.mid : this.far).aim(x, y, z, dx, dy, dz, colour); if (close) this.under.put(x, z, Math.atan2(dz, dx), BIG.has(kind) ? 5 : 2.5, 1.2, 0.7, 1, y + 0.05); return true;
    };
    // parked cars are put down once, and stay while the view does
    const view = [eye.x, eye.y, eye.z, pixels, this.reach, ...planes.flat()].join(); if (view !== this.view) {
      this.view = view; for (const s of every) s.forget();
      for (const t of this.rows) if (inside(planes, t.x, t.y, t.z, t.r) && Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z) - t.r < 3.5 * pixels) for (const p of t.cars) show(p.kind, p.colour, p.x, p.y, p.z, Math.cos(p.h), 0, Math.sin(p.h));
      for (const s of every) s.keep();
    } else for (const s of every) s.clear();
    for (const c of this.cars) {
      const l = c.lane; c.s += c.v * dt; if (c.s >= l.length) { c.s %= l.length; c.i = 0; }
      while (c.i < l.ss.length - 2 && l.ss[c.i + 1]! < c.s) c.i++;
      const i = c.i, d = l.ss[i + 1]! - l.ss[i]! || 1, t = c.s - l.ss[i]!, dx = (l.xs[i + 1]! - l.xs[i]!) / d, dy = (l.ys[i + 1]! - l.ys[i]!) / d, dz = (l.zs[i + 1]! - l.zs[i]!) / d;
      const x = l.xs[i]! + dx * t, y = l.ys[i]! + dy * t, z = l.zs[i]! + dz * t; const seen = show(c.kind, c.colour, x, y, z, dx, dy, dz); if (lit && seen) this.lights.put(x, y, z, dx, dy, dz);
    }
    if (lit) this.lights.done(); this.far.done(); this.mid.done(); this.under.done(); for (const s of this.near.values()) s.done();
  }
}
/** Rows of parked cars: a corner, how many along x and z, the bays' pitch, and the share that is taken. */
export interface Lot { x: number; z: number; y: number; bays: number; rows: number; pitch: number; row: number; full: number; turned?: boolean }
export interface ParkedCar { kind: Kind; colour: readonly number[]; x: number; y: number; z: number; h: number }
export function park(lots: readonly Lot[], from = 77): ParkedCar[] {
  let seed = from; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), out: ParkedCar[] = [], kinds: Kind[] = ['sedan', 'suv', 'hatch', 'suv', 'sedan', 'pickup'];
  for (const l of lots) for (let r = 0; r < l.rows; r++) for (let b = 0; b < l.bays; b++) { if (next() > l.full) continue; out.push({ kind: kinds[Math.floor(next() * 6)]!, colour: tint(PAINT[Math.floor(next() * PAINT.length)]!), ...(l.turned ? { x: l.x + r * l.row, z: l.z + (b + 0.5) * l.pitch } : { x: l.x + (b + 0.5) * l.pitch, z: l.z + r * l.row }), y: l.y, h: (next() < 0.6 ? Math.PI / 2 : -Math.PI / 2) - (l.turned ? Math.PI / 2 : 0) }); }
  return out;
}
