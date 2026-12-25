// Paint on the pavement, laid as thin ribbons over the ground: taxiway centrelines on the very lines the
// planes follow, and everything marked out around a gate. Also the rubber and oil that planes leave there.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { type P2, Path, wrap } from '../sim/geom.ts';
import { CONNECTORS, EDGES, NODES, STANDS, type Stand, edgesAt, isCrossing, leaving, lineNamed, offLine, onLine, pointsFrom } from '../sim/network.ts';
import { patch } from './shared.ts';
import { SURVEYED } from './site.ts';
import type { RGB } from './solids.ts';
import { THIN, uPixels } from './thin.ts';

const YELLOW: RGB = [0.74, 0.47, 0.03], WHITE: RGB = [0.72, 0.72, 0.69], RED: RGB = [0.5, 0.045, 0.03], BLACK: RGB = [0.028, 0.028, 0.03], RUBBER: RGB = [0.03, 0.03, 0.032];
const RADIUS = 30;

/** Flat strips and shapes, sorted by height so that what is painted later lies on top. */
class Paint {
  private p: number[] = []; private c: number[] = []; private ix: number[] = []; private readonly o = new Map<number, readonly [number, number, number]>(); // which way a line's edge lies from its middle, and half its width; not for stains
  strip(points: readonly P2[], wide: number, colour: RGB, y: number, alpha = 1, side = 0): void {
    const n = points.length; if (n < 2) return; const base = this.p.length / 3;
    points.forEach((q, i) => {
      const a = points[Math.max(0, i - 1)]!, b = points[Math.min(n - 1, i + 1)]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      for (const s of [-1, 1]) { const k = side + (s * wide) / 2; this.o.set(this.p.length / 3, [nx * s, nz * s, wide / 2]); this.p.push(q[0] + nx * k, y, q[1] + nz * k); this.c.push(...colour, alpha); }
      if (i) { const k = base + i * 2; this.ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
  }
  /** A stain along a line: dark in the middle, gone at the sides and both ends. */
  smear(a: P2, b: P2, wide: number, colour: RGB, y: number, alpha: number): void {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, base = this.p.length / 3, n = 8;
    for (let i = 0; i <= n; i++) { const t = i / n, fade = Math.min(1, Math.min(t, (1 - t) * 2) * 3); for (const s of [-1, 0, 1]) { const k = (s * wide) / 2; this.p.push(a[0] + (b[0] - a[0]) * t + nx * k, y, a[1] + (b[1] - a[1]) * t + nz * k); this.c.push(...colour, s ? 0 : alpha * fade); }
      if (i) for (const q of [0, 1]) { const k = base + (i - 1) * 3 + q; this.ix.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } }
  }
  dashes(a: P2, b: P2, wide: number, on: number, off: number, colour: RGB, y: number, side = 0): void {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (d: number): P2 => [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L];
    for (let d = 0; d < L; d += on + off) this.strip([at(d), at(Math.min(L, d + on))], wide, colour, y, 1, side);
  }
  spot(x: number, z: number, r: number, colour: RGB, y: number, alpha: number): void {
    const base = this.p.length / 3, n = 12; this.p.push(x, y, z); this.c.push(...colour, alpha);
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI, k = r * (0.75 + 0.25 * Math.sin(a * 3 + x)); this.p.push(x + Math.cos(a) * k, y, z + Math.sin(a) * k); this.c.push(...colour, 0); if (i) this.ix.push(base, base + i + 1, base + i); }
  }
  build(): BufferGeometry {
    const g = new BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 4));
    const out = new Float32Array(n * 3); for (const [i, v] of this.o) out.set(v, i * 3); g.setAttribute('out_', new BufferAttribute(out, 3));
    g.setAttribute('normal', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(new BufferAttribute(new Uint32Array(this.ix), 1)); return g;
  }
}
const rounded = (points: readonly P2[], radius = RADIUS): P2[] => { const w = new Path(points, radius, 6); return w.xs.map((x, i) => [x, w.zs[i]!] as const); };
/** Only the bent part of a corner, so the straights are not painted twice. */
function corner(a: P2, b: P2, c: P2): P2[] {
  const w = new Path([a, b, c], RADIUS, 6), out: P2[] = [];
  w.xs.forEach((x, i) => { if (w.bend[i]! > 0.002 || (w.bend[i + 1] ?? 0) > 0.002 || (w.bend[i - 1] ?? 0) > 0.002) out.push([x, w.zs[i]!]); });
  return out;
}

function taxiLines(b: Paint): void {
  const line = (points: readonly P2[]) => { b.strip(points, 0.62, BLACK, 0.02, 0.75); b.strip(points, 0.32, YELLOW, 0.026); };
  for (const e of EDGES) line(e.points.length > 2 ? rounded(e.points) : e.points);
  for (const node of Object.keys(NODES)) {
    const all = edgesAt(node).filter((e) => !isCrossing(e));
    all.forEach((e, i) => all.slice(i + 1).forEach((f) => {
      const turn = Math.abs(wrap(leaving(e, node) - leaving(f, node))); if (turn > 3.0 || turn < 0.5) return;
      line(corner(pointsFrom(e, node)[1]!, NODES[node]!, pointsFrom(f, node)[1]!));
    }));
  }
  for (const c of Object.values(CONNECTORS)) for (const path of [...Object.values(c.entries), ...Object.values(c.exits).map((x) => x?.path)]) if (path) {
    // where it meets the runway the line runs on beside the white one, as real ones do
    const l = lineNamed(c.line), over = (q: P2) => Math.abs(onLine(l, ...q)[1]), out = over(path[0]!) < 0.1 ? path : [...path].reverse(), a = onLine(l, ...out[0]!)[0], b = onLine(l, ...out[1]!)[0], beside = 0.95 * c.side, on = Math.sign(a - b);
    line(rounded([offLine(l, a + on * 24, beside), offLine(l, a - on * 4, beside), ...out.slice(1), c.hold]));
  }
}

/** The ground one parked plane needs, open towards the taxilane. */
function envelope(s: Stand): P2[] {
  const c = Math.cos(s.heading), n = Math.sin(s.heading), at = (f: number, r: number): P2 => [s.stop[0] + c * f - n * r, s.stop[1] + n * f + c * r], wing = s.span / 2 + 2.5, tail = s.span > 45 ? -54 : -36;
  return [at(tail, wing), at(-11, wing), at(-2, 6.2), at(6.5, 6.2), at(6.5, -6.2), at(-2, -6.2), at(-11, -wing), at(tail, -wing)];
}
const inside = ([x, z]: P2, o: readonly P2[]): boolean => { let on = false; o.forEach(([ax, az], i) => { const [bx, bz] = o[(i + 1) % o.length]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on; }); return on; };
/** The red line round a stand, less whatever falls inside the next one, so that two gates close together share a corner instead of crossing. */
export function outline(s: Stand): P2[][] {
  const edge = envelope(s), near = Object.values(STANDS).filter((t) => t !== s && t.area !== 'ga' && Math.hypot(t.stop[0] - s.stop[0], t.stop[1] - s.stop[1]) < 130).map(envelope), runs: P2[][] = [[]];
  for (let i = 1; i < edge.length; i++) {
    const [a, c] = [edge[i - 1]!, edge[i]!], n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.5);
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const q: P2 = [a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n]; if (near.some((o) => inside(q, o))) { if (runs[runs.length - 1]!.length) runs.push([]); } else runs[runs.length - 1]!.push(q); }
  }
  return runs.filter((r) => r.length > 3);
}

/** Around one stand: lead-in, stop marks, the red line vehicles stay behind, boxes for equipment, wear. */
function gate(b: Paint, s: Stand): void {
  const d: P2 = [Math.cos(s.heading), Math.sin(s.heading)], at = (f: number, r: number): P2 => [s.stop[0] + d[0] * f - d[1] * r, s.stop[1] + d[1] * f + d[0] * r];
  const node = NODES[s.node]!, back = Math.hypot(node[0] - s.stop[0], node[1] - s.stop[1]);
  // rubber along the wheels' tracks, oil where engines and noses stand
  for (const r of [-3.1, 0, 3.1]) b.smear(at(-back * 0.85, r), at(r ? -14 : 1, r), r ? 2.2 : 1.3, RUBBER, 0.012, 0.34);
  for (const [f, r, k] of [[-1, 0, 2.4], [-17, -5.5, 2.6], [-17, 5.5, 2.6], [-3, 0.6, 1.1], [-15, 0, 3]] as const) b.spot(...at(f, r), k, RUBBER, 0.014, 0.4);
  if (SURVEYED) return; // the rest is painted there as it really is: see paintSfo.ts
  b.strip([node, at(0, 0)], 0.5, BLACK, 0.02, 0.7); b.strip([node, at(1.5, 0)], 0.26, YELLOW, 0.026);
  for (const e of edgesAt(s.node)) { const p = pointsFrom(e, s.node)[1]!; const c = corner(p, node, at(0, 0)); b.strip(c, 0.5, BLACK, 0.02, 0.7); b.strip(c, 0.26, YELLOW, 0.026); }
  if (s.area === 'ga') return;
  // stop bars for the types that use the stand
  for (const f of [0, -1.6, -3.4]) b.strip([at(f, -1.4), at(f, 1.4)], 0.22, YELLOW, 0.028);
  for (const run of outline(s)) { b.strip(run, 0.56, WHITE, 0.022, 0.85); b.strip(run, 0.3, RED, 0.028); }
  // where the bridge's wheels travel nothing may stand
  const x0 = -4, x1 = 5, y0 = -14.6, y1 = -8.2; for (let k = 0; k < 9; k++) b.strip([at(x0 + k, y0), at(Math.min(x1, x0 + k + 2.4), y1)], 0.16, RED, 0.024, 0.85);
  b.strip([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), at(x0, y0)], 0.18, RED, 0.026, 0.95);
  // staging for carts and loaders
  const q0 = 9, q1 = 15.5; b.strip([at(-3.5, q0), at(6, q0), at(6, q1), at(-3.5, q1), at(-3.5, q0)], 0.15, WHITE, 0.024); for (const f of [-0.3, 2.8]) b.strip([at(f, q0), at(f, q1)], 0.12, WHITE, 0.024);
}
/** The vehicle road in front of the noses along Terminal 1's north side, with its zipper edges and crossings. */
function road(b: Paint, a: P2, c: P2, wide: number): void {
  for (const s of [-1, 1]) { b.dashes(a, c, 0.24, 1.2, 1.2, WHITE, 0.024, (s * wide) / 2); const L = Math.hypot(c[0] - a[0], c[1] - a[1]), k = 1.2 / L; b.dashes([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k], c, 0.24, 1.2, 1.2, WHITE, 0.024, (s * (wide - 0.5)) / 2); }
  b.dashes(a, c, 0.14, 3, 6, WHITE, 0.024);
}
export const SERVICE_ROADS: readonly (readonly [P2, P2])[] = SURVEYED ? [] : [[[930, 268], [1552, 268]]];

export function apron(): Mesh {
  const b = new Paint();
  if (!SURVEYED) taxiLines(b); for (const s of Object.values(STANDS)) gate(b, s); for (const [a, c] of SERVICE_ROADS) road(b, a, c, 6.4);
  const m = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, depthWrite: false }), {
    key: 'apron-paint', uniforms: { uPixels }, vertexPars: `attribute vec3 out_; centroid varying float vFaint; ${THIN}`, pars: 'centroid varying float vFaint;',
    // yellow and white keep a pixel; the black beside them goes before it is too thin to show evenly
    vertex: `vFaint = 1.; if (out_.z > 0.) { bool hem = color.r < .1; float add = hem ? 0. : wider(transformed, out_.xy, out_.z, color.b < .1 && color.g > .2 ? 1.7 : 1.35); transformed.xz += out_.xy * add;
      vFaint = hem ? 1. - smoothstep(.09, .2, distance(cameraPosition, transformed) / uPixels) : max(.14, fainter(out_.z, add, color.b < .1 && color.g > .2 ? .4 : .15)); }`,
    color: `float worn = texture2D(uNoise, vWorld.xz / 1.7).r * .6 + texture2D(uNoise, vWorld.xz / 13.).b * .5; float close = shown(.4);
      diffuseColor.a *= vFaint * mix(.86, smoothstep(.12, .42, worn) * .94, close); diffuseColor.rgb *= .84 + .24 * worn; diffuseColor = clamp(diffuseColor, 0., 1.);`,
  }));
  m.receiveShadow = true; m.renderOrder = 1; return m;
}
