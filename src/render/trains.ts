// The trains: San Francisco's people mover and BART, and Atlanta's SkyTrain and MARTA, in and out of their platforms.
import { type BufferGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { patch } from './shared.ts';
import { ATL } from './site.ts';
import { Builder, type RGB } from './solids.ts';
import type { Rails, Run } from './viaducts.ts';

type Height = (x: number, z: number) => number;
const PUSH = 0.9, DWELL = 25, SEA = -3.4; // m/s² either way, seconds at a stop
const MOVER = ATL ? { cars: 2, long: 11.8, pitch: 12.4, top: 13.3 } : { cars: 3, long: 12.75, pitch: 13.45, top: 13.3 };
const BART = ATL ? { cars: 8, long: 22.4, pitch: 22.9, top: 20 } : { cars: 9, long: 21, pitch: 21.4, top: 20 };
/** Seconds BART stands at the platform, and from one train on a track to the next. */
const STAND = 150, EVERY = 600;

/** A line in space, by metres along it. */
export class Line {
  readonly length: number; readonly loop: boolean; private readonly at: readonly Vector3[]; private readonly arc: Float64Array;
  /** `loop`: it ends where it begins, and goes on from there. */
  constructor(p: readonly number[], height: Height, loop = false) {
    this.loop = loop;
    this.at = Array.from({ length: p.length / 3 }, (_, i) => new Vector3(p[i * 3]!, Math.max(height(p[i * 3]!, p[i * 3 + 1]!), SEA) + p[i * 3 + 2]!, p[i * 3 + 1]!));
    this.arc = new Float64Array(this.at.length); for (let i = 1; i < this.at.length; i++) this.arc[i] = this.arc[i - 1]! + this.at[i]!.distanceTo(this.at[i - 1]!); this.length = this.arc[this.arc.length - 1]!;
  }
  put(s: number, out: Vector3): Vector3 {
    if (this.loop) s = ((s % this.length) + this.length) % this.length; let a = 0, b = this.arc.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.arc[m]! <= s) a = m; else b = m; }
    const u = this.arc[a]!, v = this.arc[b]!; return out.lerpVectors(this.at[a]!, this.at[b]!, Math.min(1, Math.max(0, (s - u) / (v - u || 1))));
  }
}
/** Metres covered `t` seconds after setting off for a place `far` metres on, at no more than `top`. */
export function covered(t: number, far: number, top: number): number {
  const v = Math.min(top, Math.sqrt(far * PUSH)), ramp = v / PUSH, all = far / v + ramp;
  return t <= 0 ? 0 : t >= all ? far : t < ramp ? (PUSH * t * t) / 2 : t > all - ramp ? far - (PUSH * (all - t) ** 2) / 2 : v * (t - ramp / 2);
}
const lasts = (far: number, top: number): number => { const v = Math.min(top, Math.sqrt(far * PUSH)); return far / v + v / PUSH; };
/** Where a train is `t` seconds into its round of `stops`, on a line that comes back to its start after `length`. */
export function round(stops: readonly number[], length: number, top: number): { period: number; at: (t: number) => number } {
  const legs = stops.map((s, i) => ({ s, far: (stops[i + 1] ?? stops[0]! + length) - s })), starts: number[] = []; let period = 0;
  for (const l of legs) { starts.push(period); period += DWELL + lasts(l.far, top); }
  return { period, at: (t) => { const u = ((t % period) + period) % period; let i = legs.length - 1; while (starts[i]! > u) i--; return legs[i]!.s + covered(u - starts[i]! - DWELL, legs[i]!.far, top); } };
}

const STEEL: RGB = [0.5, 0.51, 0.52], BLUE: RGB = [0.21, 0.35, 0.5], DARK: RGB = [0.02, 0.028, 0.036], SKIRT: RGB = [0.05, 0.05, 0.055], LIT = 2;
/** One car, its middle at the origin: body with sloping shoulders, a band of windows, doors, a dark skirt. */
function car(long: number, wide: number, high: number, body: RGB, stripe: RGB, doors: readonly number[]): BufferGeometry {
  const b = new Builder(), h = wide / 2, L = long / 2, ring: [number, number][] = [[-h + 0.1, 0.55], [-h, 0.8], [-h, high - 0.5], [-h + 0.42, high], [h - 0.42, high], [h, high - 0.5], [h, 0.8], [h - 0.1, 0.55]], v = (x: number, [z, y]: [number, number]) => new Vector3(x, y, z);
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.quad(v(-L, q), v(L, q), v(L, p), v(-L, p), new Vector3(0, (q[0] - p[0]) / l, -(q[1] - p[1]) / l), i === 3 ? [body[0] * 0.8, body[1] * 0.8, body[2] * 0.8] : body, [0, 0, 0, 0, 0, 0, 0, 0]); });
  const mid = ring.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8] as [number, number], [0, 0] as [number, number]);
  for (const x of [-L, L]) ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!, [a, c] = x > 0 ? [p, q] : [q, p]; b.quad(v(x, mid), v(x, a), v(x, c), v(x, c), new Vector3(Math.sign(x), 0, 0), body, [0, 0, 0, 0, 0, 0, 0, 0]); });
  b.box(0, 0.05, 0, long * 0.94, 0.6, wide * 0.8, SKIRT); b.box(0, 1.05, 0, long - 0.1, 0.22, wide + 0.03, stripe);
  b.box(0, 1.75, 0, long + 0.04, high * 0.24, wide * 0.72, DARK); // the ends
  const edges = [-L + 0.5, ...doors.flatMap((d) => [d - 0.85, d + 0.85]), L - 0.5]; b.tag = LIT; for (let i = 0; i < edges.length; i += 2) b.box((edges[i]! + edges[i + 1]!) / 2, 1.6, 0, edges[i + 1]! - edges[i]! - 0.16, high * 0.27, wide + 0.05, DARK);
  for (const d of doors) for (const k of [-0.36, 0.36]) b.box(d + k, 1.35, 0, 0.5, high * 0.36, wide + 0.04, DARK);
  return b.build();
}

interface Mover { line: Line; at: (t: number) => number; lag: number }
interface Shuttle { into: Line; out: Line; stop: number; from: number; lag: number }
export class Trains {
  readonly group = new Group(); private readonly movers: Mover[]; private readonly shuttles: Shuttle[]; private time = 0;
  private readonly small: InstancedMesh; private readonly large: InstancedMesh; private readonly m = new Matrix4(); private readonly a = new Vector3(); private readonly b = new Vector3(); private readonly up = new Vector3(0, 1, 0); private readonly side = new Vector3();
  constructor(rails: Rails, height: Height) {
    const paint = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), { key: 'trains', emissive: 'if (vColor.a > 1.5) totalEmissiveRadiance += vec3(1., .86, .62) * .8 * uDark;' });
    this.movers = rails.mover.flatMap((r, k) => { const line = new Line(r.p, height, !r.back), way = round(r.stops, line.length - 2 * r.back, MOVER.top), n = k ? 5 : 2; return Array.from({ length: n }, (_, i) => ({ line, at: way.at, lag: (i * way.period) / n + k * 47 })); });
    this.shuttles = rails.bart.map(([i, o]: readonly [Run, Run], k) => ({ into: new Line(i.p, height), out: new Line(o.p, height), stop: i.stops[0]!, from: o.stops[0]!, lag: k * 270 + 380 }));
    const mesh = (g: BufferGeometry, n: number) => { const m = new InstancedMesh(g, paint, n); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    this.small = mesh(car(MOVER.long, 2.85, 3.4, STEEL, BLUE, [-3, 3]), this.movers.length * MOVER.cars); this.large = mesh(car(BART.long, 3.2, 3.5, [0.56, 0.57, 0.57], ATL ? [0.62, 0.2, 0.02] : [0.03, 0.17, 0.34], [-6.6, 0, 6.6]), this.shuttles.length * BART.cars);
    this.update(0);
  }
  /** A car on both its trucks; out of sight once either has left the line. */
  private seat(mesh: InstancedMesh, i: number, line: Line, s: number, long: number): void {
    const reach = long * 0.35; if (!line.loop && (s - reach < 0 || s + reach > line.length)) { mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); return; }
    const a = line.put(s - reach, this.a), b = line.put(s + reach, this.b); this.side.copy(b).sub(a).normalize(); const along = this.side, right = b.clone().sub(a).cross(this.up).normalize(), up = right.clone().cross(along);
    this.m.makeBasis(along, up, right).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); mesh.setMatrixAt(i, this.m);
  }
  update(passed: number): void {
    this.time += Math.max(0, passed); let i = 0;
    for (const t of this.movers) { const s = t.at(this.time + t.lag); for (let k = 0; k < MOVER.cars; k++) this.seat(this.small, i++, t.line, s + (k - (MOVER.cars - 1) / 2) * MOVER.pitch, MOVER.long); }
    i = 0;
    for (const t of this.shuttles) {
      const u = (this.time + t.lag) % EVERY, half = (BART.cars * BART.pitch) / 2, room = t.stop + half, comes = lasts(room, BART.top), away = u - comes - STAND, s = away < 0 ? covered(u, room, BART.top) - half : t.from + covered(away, 4000, BART.top);
      for (let k = 0; k < BART.cars; k++) this.seat(this.large, i++, away < 0 ? t.into : t.out, s + (k - (BART.cars - 1) / 2) * BART.pitch, BART.long);
    }
    this.small.instanceMatrix.needsUpdate = this.large.instanceMatrix.needsUpdate = true;
  }
}
