// Flaps and spoilers. The models have none, so the wing is measured from its triangles and panels are hung on it.
import { BufferAttribute, type BufferGeometry, BufferGeometry as Geometry, DynamicDrawUsage, Mesh, MeshStandardMaterial } from 'three';
import type { Plane } from '../sim/plane.ts';

/** One cut through the right wing, in the plane's frame (x forward, y up): trailing edge, and the hinge of the spoiler. */
interface Cut { z: number; back: number; y: number; hinge: number; top: number }
export interface Wing { cuts: Cut[]; flap: number; spoiler: number }

const AT = [0.15, 0.3, 0.43, 0.45, 0.56, 0.68]; // of the half span; the gap is where the thrust passes
const FLAPS: readonly [number, number][] = [[0, 1], [1, 2], [3, 4], [4, 5]], SPOILERS: readonly [number, number][] = [[1, 2], [3, 4]];
const measured = new WeakMap<BufferGeometry, Wing | null>();

type Segment = [number, number, number, number];
/** Where the plane z = const cuts the model: segments as x0, y0, x1, y1 with x0 <= x1. */
function slice(g: BufferGeometry, z: number): Segment[] {
  const p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, out: Segment[] = [];
  // the mesh is turned a quarter: model z runs aft, model x runs to the right
  const v = (i: number): [number, number, number] => { const k = ix ? ix.getX(i) : i; return [-p.getZ(k), p.getY(k), p.getX(k)]; };
  for (let i = 0; i < n; i += 3) {
    const t = [v(i), v(i + 1), v(i + 2)], hit: [number, number][] = [];
    for (let e = 0; e < 3; e++) { const a = t[e]!, b = t[(e + 1) % 3]!; if ((a[2] < z) === (b[2] < z)) continue; const k = (z - a[2]) / (b[2] - a[2]); hit.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
    if (hit.length === 2) { const [a, b] = hit[0]![0] <= hit[1]![0] ? [hit[0]!, hit[1]!] : [hit[1]!, hit[0]!]; out.push([...a, ...b]); }
  }
  return out;
}
const heights = (s: Segment[], x: number): number[] => s.filter((q) => q[0] <= x && q[2] >= x).map((q) => (q[2] - q[0] < 1e-6 ? q[1] : q[1] + ((q[3] - q[1]) * (x - q[0])) / (q[2] - q[0])));

export function measure(g: BufferGeometry, span: number): Wing | null {
  const known = measured.get(g); if (known !== undefined) return known;
  const flap = span * 0.03, spoiler = span * 0.021, cuts: Cut[] = [];
  for (const f of AT) {
    const z = (f * span) / 2, s = slice(g, z).sort((a, b) => a[0] - b[0]), runs: { from: number; to: number }[] = [];
    for (const q of s) { const r = runs.at(-1); if (r && q[0] <= r.to + span * 0.055) r.to = Math.max(r.to, q[2]); else runs.push({ from: q[0], to: q[2] }); }
    // the wing is the longest run; the tailplane is shorter and further aft
    const w = runs.sort((a, b) => b.to - b.from - (a.to - a.from))[0]; if (!w || w.to - w.from < span * 0.03) continue;
    const hinge = w.from + flap * 0.5 + spoiler, near = (x: number) => { for (let k = 0; k < 40; k++) { const h = heights(s, x + k * 0.1); if (h.length) return h; } return []; }, tail = near(w.from + 0.12), top = near(hinge); if (!tail.length || !top.length) continue;
    cuts.push({ z, back: w.from, y: Math.max(...tail) - 0.03, hinge, top: Math.max(...top) + 0.025 });
  }
  // near the body an engine or a fairing can hide the edge: carry on from the cut outside it
  const inner = cuts.find((c) => c.z > 0.16 * (span / 2)), first = cuts[0]!;
  if (inner && (first === inner || Math.abs(first.back - inner.back) > span * 0.04 || Math.abs(first.y - inner.y) > span * 0.025)) {
    if (first !== inner) cuts.shift();
    cuts.unshift({ ...inner, z: (AT[0]! * span) / 2, y: inner.y - span * 0.008, top: inner.top - span * 0.008 });
  }
  // a cut that met a hole in the skin takes its place on the line between its neighbours
  AT.forEach((f, i) => {
    const z = (f * span) / 2, m = cuts[i - 1], n = cuts[i]; if (!m || !n || Math.abs(n.z - z) < 0.01) return;
    const k = (z - m.z) / (n.z - m.z), at = (a: number, b: number) => a + (b - a) * k;
    cuts.splice(i, 0, { z, back: at(m.back, n.back), y: at(m.y, n.y), hinge: at(m.hinge, n.hinge), top: at(m.top, n.top) });
  });
  const wing = cuts.length === AT.length ? { cuts, flap, spoiler } : null;
  measured.set(g, wing); return wing;
}

export const paint = new MeshStandardMaterial({ color: 0xc4c8ca, roughness: 0.5, metalness: 0.15, side: 2, flatShading: true });
/** What the crew has set: flaps 0 to 1, spoilers 0 to 1. */
export function wanted(p: Plane): { flap: number; spoiler: number } {
  const rolling = p.phase === 'rollout' && p.v > 12;
  if (p.phase === 'final' || p.phase === 'flare' || rolling) return { flap: 1, spoiler: rolling ? 1 : 0 };
  if (p.phase === 'pattern') return { flap: 0.4, spoiler: 0 };
  const leaving = ['taxiOut', 'holding', 'entering', 'lined', 'roll'].includes(p.phase) || p.phase === 'climb' && p.alt < 300;
  return { flap: leaving ? 0.35 : 0, spoiler: 0 };
}

export class Surfaces {
  readonly mesh: Mesh; private readonly at: BufferAttribute; private readonly wing: Wing;
  private flap = -1; private spoiler = -1; private drawn = '';
  constructor(wing: Wing) {
    this.wing = wing; const quads = (FLAPS.length + SPOILERS.length) * 2, g = new Geometry(), ix: number[] = [];
    this.at = new BufferAttribute(new Float32Array(quads * 12), 3); this.at.setUsage(DynamicDrawUsage); g.setAttribute('position', this.at);
    for (let q = 0; q < quads; q++) ix.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    g.setIndex(ix); this.mesh = new Mesh(g, paint); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  update(p: Plane, dt: number, near: boolean): void {
    const w = wanted(p); if (this.flap < 0) { this.flap = w.flap; this.spoiler = w.spoiler; }
    const move = (now: number, to: number, rate: number) => now + Math.max(-rate * dt, Math.min(rate * dt, to - now));
    this.flap = move(this.flap, w.flap, 0.12); this.spoiler = move(this.spoiler, w.spoiler, 1.6); // flaps crawl, spoilers snap up
    this.mesh.visible = near && this.flap + this.spoiler > 0.02; if (!this.mesh.visible) return;
    const key = `${this.flap.toFixed(3)} ${this.spoiler.toFixed(3)}`; if (key === this.drawn) return; this.drawn = key; this.build();
  }
  private build(): void {
    const { cuts, flap, spoiler } = this.wing; let i = 0;
    const put = (x: number, y: number, z: number) => this.at.setXYZ(i++, x, y, z);
    for (const side of [1, -1]) {
      const down = this.flap * 0.62, long = flap * (0.35 + 0.65 * Math.min(1, this.flap * 2)), up = this.spoiler * 0.95;
      for (const [a, b] of FLAPS) { const m = cuts[a]!, n = cuts[b]!, dx = Math.cos(down) * long, dy = Math.sin(down) * long;
        put(m.back + 0.1, m.y, side * m.z); put(n.back + 0.1, n.y, side * n.z); put(n.back - dx, n.y - dy, side * n.z); put(m.back - dx, m.y - dy, side * m.z); }
      for (const [a, b] of SPOILERS) { const m = cuts[a]!, n = cuts[b]!, dx = Math.cos(up) * spoiler, dy = Math.sin(up) * spoiler, k = this.spoiler > 0.02 ? 1 : 0;
        put(m.hinge, m.top, side * m.z); put(n.hinge, n.top, side * n.z); put(n.hinge - dx * k, n.top + dy * k, side * n.z); put(m.hinge - dx * k, m.top + dy * k, side * m.z); }
    }
    this.at.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); }
}
