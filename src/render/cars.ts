// Traffic on the real roads around the airport. Each car keeps to one lane of one road and starts again at its end.
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { patch } from './shared.ts';
import type { Kind } from './vehicles/builds.ts';
import { car } from './vehicles/carModel.ts';
import { Set3, tint } from './vehicles/fleet.ts';
import { HEAVY, van } from './vehicles/heavyModels.ts';
import { GLASS, LAMP, type Shape, TAIL, createShape } from './vehicles/solid.ts';

export interface Road { p: number[]; n: number; one: boolean; v: number }
interface Lane { xs: Float32Array; ys: Float32Array; zs: Float32Array; ss: Float32Array; length: number; v: number }
interface Car { lane: Lane; s: number; v: number; i: number; kind: Kind; colour: readonly number[] }
const PAINT = [0xd8dadb, 0x9ea2a6, 0x2a2c2f, 0x16181a, 0x7d1414, 0x1c3557, 0xb9bcc0, 0xf0f0ee];

function lanes(roads: readonly Road[], height: (x: number, z: number) => number): Lane[] {
  const out: Lane[] = [];
  for (const r of roads) for (const way of r.one ? [1] : [1, -1]) for (let k = 0; k < r.n; k++) {
    // steps of about 14 m, so a road follows the hills between its mapped corners
    const pts: [number, number, number][] = [];
    for (let i = 0; i + 5 < r.p.length; i += 3) { const [a, b, c, d, e, f] = r.p.slice(i, i + 6) as [number, number, number, number, number, number], n = Math.max(1, Math.ceil(Math.hypot(d - a, e - b) / 14)); for (let j = 0; j < n; j++) { const t = j / n; pts.push([a + (d - a) * t, b + (e - b) * t, c + (f - c) * t]); } }
    if (way < 0) pts.reverse();
    // keep right: one-way roads spread about their middle
    const off = (r.one ? k - (r.n - 1) / 2 : k + 0.5) * 3.5, n = pts.length; if (n < 3) continue;
    const l: Lane = { xs: new Float32Array(n), ys: new Float32Array(n), zs: new Float32Array(n), ss: new Float32Array(n), length: 0, v: r.v };
    pts.forEach(([x, z, up], i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; l.xs[i] = x - ((b[1] - a[1]) / L) * off; l.zs[i] = z + ((b[0] - a[0]) / L) * off; l.ys[i] = Math.max(height(x, z), -3.4) + up; if (i) l.ss[i] = l.ss[i - 1]! + Math.hypot(l.xs[i]! - l.xs[i - 1]!, l.zs[i]! - l.zs[i - 1]!); });
    l.length = l.ss[n - 1]!; out.push(l);
  }
  return out;
}
/** The stretches laid since the picture was taken: asphalt with edge and lane lines, just above the ground. */
export function newRoads(roads: readonly Road[], inside: (x: number, z: number) => boolean): Mesh {
  const p: number[] = [], uv: number[] = [], size: number[] = [], ix: number[] = [];
  for (const r of roads) {
    const half = r.one ? r.n * 1.75 + 0.8 : r.n * 3.5 + 0.8; let s = 0;
    for (let i = 0; i + 5 < r.p.length; i += 3) {
      const [a, b, , c, d] = r.p.slice(i, i + 6) as [number, number, number, number, number, number], L = Math.hypot(c - a, d - b); if (L < 0.1) continue;
      const steps = Math.max(1, Math.ceil(L / 12)), dx = (c - a) / L, dz = (d - b) / L;
      for (let k = 0; k < steps; k++) { const u = (k / steps) * L, v = ((k + 1) / steps) * L; if (!inside(a + dx * (u + v) / 2, b + dz * (u + v) / 2)) continue;
        const at = p.length / 3; for (const [q, side] of [[u - 0.6, -1], [u - 0.6, 1], [v + 0.6, 1], [v + 0.6, -1]] as const) { p.push(a + dx * q - dz * half * side, 0.03, b + dz * q + dx * half * side); uv.push(s + q, side * half); size.push(half); }
        ix.push(at, at + 1, at + 2, at, at + 2, at + 3); }
      s += L;
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('halfW', new Float32BufferAttribute(size, 1));
  g.setAttribute('normal', new Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = patch(new MeshStandardMaterial({ roughness: 0.9, side: 2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), {
    key: 'roads', vertexPars: 'attribute float halfW; varying float vHalf;', vertex: 'vHalf = halfW;', pars: 'varying float vHalf;',
    color: `float n = texture2D(uNoise, vWorld.xz / 5.).r; diffuseColor.rgb = vec3(.052, .053, .056) * (.8 + .4 * n); float e = vHalf - .8 - abs(vSurf.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5), line(e, .09) + stripe(vSurf.y + vHalf - .8 - .07, 3.5, 0., .14) * step(.6, e) * stripe(vSurf.x, 12., 0., 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .33, .3), step(e, -.45));`,
  });
  const mesh = new Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
/** Every car has one plain shape for far off and, near the camera, the full model of its kind. */
const KINDS: Record<Kind, { build: (s: Shape) => void; share: number }> = {
  sedan: { build: (s) => car(s, 'sedan'), share: 36 }, suv: { build: (s) => car(s, 'suv'), share: 34 }, hatch: { build: (s) => car(s, 'hatch'), share: 11 }, pickup: { build: (s) => car(s, 'pickup'), share: 9 },
  van: { build: (s) => van(s), share: 6 }, bus: { build: HEAVY.bus, share: 2 }, truck: { build: HEAVY.truck, share: 2 }, semi: { build: HEAVY.semi, share: 0 },
};
const NAMES = Object.keys(KINDS) as Kind[], NEAR = 420, MOST_NEAR = 140;
function plain(): BufferGeometry {
  const s = createShape(); s.hull([[2.25, 0.62], [2.1, 0.8], [1.1, 0.95], [-1.9, 0.98], [-2.25, 0.8]], 0.3, 0.84, 0.92, null); s.cabin([-1.75, 1.15], [-1.1, 0.35], [0.95, 1.46], [0.84, 0.66], GLASS);
  for (const z of [[-0.75, -0.4], [0.4, 0.75]] as [number, number][]) { s.box([2.18, 2.28], [0.55, 0.72], z, LAMP); s.box([-2.28, -2.18], [0.65, 0.82], z, TAIL); } return s.build();
}
export class Cars {
  readonly group = new Group(); private readonly cars: Car[] = []; private readonly far: Set3; private readonly near = new Map<Kind, Set3>(); private readonly parked: readonly ParkedCar[];
  constructor(roads: readonly Road[], height: (x: number, z: number) => number, share: number, parked: readonly ParkedCar[]) {
    this.parked = parked;
    const all = lanes(roads, height); let seed = 5; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const total = NAMES.reduce((n, k) => n + KINDS[k].share, 0), pick = (): Kind => { let r = next() * total; return NAMES.find((k) => (r -= KINDS[k].share) < 0) ?? 'sedan'; };
    for (const lane of all) for (let s = next() * 90; s < lane.length; s += (40 + next() * 150) / share * (lane.v > 20 ? 1 : 1.25)) this.cars.push({ lane, s, v: lane.v * (0.88 + next() * 0.24), i: 0, kind: pick(), colour: tint(PAINT[Math.floor(next() * PAINT.length)]!) });
    this.far = new Set3(plain(), this.cars.length + parked.length, false); this.group.add(this.far.mesh);
    for (const k of NAMES) if (KINDS[k].share) { const s = createShape(); KINDS[k].build(s); const set = new Set3(s.build(), MOST_NEAR); this.near.set(k, set); this.group.add(set.mesh); }
  }
  get count(): number { return this.cars.length; }
  update(dt: number, eye: { x: number; y: number; z: number }): void {
    this.far.clear(); for (const s of this.near.values()) s.clear();
    const show = (kind: Kind, colour: readonly number[], x: number, y: number, z: number, dx: number, dy: number, dz: number) => { const d = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2; const set = this.near.get(kind)!; (d < NEAR * NEAR && !set.full ? set : this.far).aim(x, y, z, dx, dy, dz, colour); };
    for (const c of this.cars) {
      const l = c.lane; c.s += c.v * dt; if (c.s >= l.length) { c.s %= l.length; c.i = 0; }
      while (c.i < l.ss.length - 2 && l.ss[c.i + 1]! < c.s) c.i++;
      const i = c.i, d = l.ss[i + 1]! - l.ss[i]! || 1, t = c.s - l.ss[i]!, dx = (l.xs[i + 1]! - l.xs[i]!) / d, dy = (l.ys[i + 1]! - l.ys[i]!) / d, dz = (l.zs[i + 1]! - l.zs[i]!) / d;
      show(c.kind, c.colour, l.xs[i]! + dx * t, l.ys[i]! + dy * t, l.zs[i]! + dz * t, dx, dy, dz);
    }
    for (const p of this.parked) show(p.kind, p.colour, p.x, p.y, p.z, Math.cos(p.h), 0, Math.sin(p.h));
    this.far.done(); for (const s of this.near.values()) s.done();
  }
}
/** Rows of parked cars: a corner, how many along x and z, the bays' pitch, and the share that is taken. */
export interface Lot { x: number; z: number; y: number; bays: number; rows: number; pitch: number; row: number; full: number }
export interface ParkedCar { kind: Kind; colour: readonly number[]; x: number; y: number; z: number; h: number }
export function park(lots: readonly Lot[]): ParkedCar[] {
  let seed = 77; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), out: ParkedCar[] = [], kinds: Kind[] = ['sedan', 'suv', 'hatch', 'suv', 'sedan', 'pickup'];
  for (const l of lots) for (let r = 0; r < l.rows; r++) for (let b = 0; b < l.bays; b++) { if (next() > l.full) continue; out.push({ kind: kinds[Math.floor(next() * 6)]!, colour: tint(PAINT[Math.floor(next() * PAINT.length)]!), x: l.x + (b + 0.5) * l.pitch, y: l.y, z: l.z + r * l.row, h: next() < 0.6 ? Math.PI / 2 : -Math.PI / 2 }); }
  return out;
}
