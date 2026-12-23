// Moored boats seen from close by: curved hulls, sloping cabins, rails and rigging.
import { BufferAttribute, BufferGeometry, CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { Builder, type RGB } from './solids.ts';

const WHITE: RGB = [0.74, 0.74, 0.72], GLASS: RGB = [0.02, 0.03, 0.045], STEEL: RGB = [0.5, 0.52, 0.54], TEAK: RGB = [0.36, 0.25, 0.15], CANVAS: RGB = [0.03, 0.09, 0.22], ANTIFOUL: RGB = [0.16, 0.03, 0.025], BLACK: RGB = [0.03, 0.03, 0.035];
type P = readonly [number, number, number];
const v = (p: P) => new Vector3(...p), UP = new Vector3(0, 1, 0);

/** A thin round bar from one point to another. */
function bar(b: Builder, from: P, to: P, r: number, colour: RGB, sides = 5): void {
  const a = v(from), way = v(to).sub(a), long = way.length();
  b.add(new CylinderGeometry(r, r, long, sides, 1, true), colour, new Matrix4().compose(a.addScaledVector(way, 0.5), new Quaternion().setFromUnitVectors(UP, way.normalize()), new Vector3(1, 1, 1)));
}
/** A block whose top is smaller than its foot: `low` and `high` are x0, x1 and half the width. */
function block(b: Builder, low: P, high: P, y0: number, y1: number, colour: RGB, top: RGB = colour): void {
  const ring = ([x0, x1, w]: P, y: number): P[] => [[x0, y, -w], [x1, y, -w], [x1, y, w], [x0, y, w]], f = ring(low, y0), t = ring(high, y1);
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, [p, q, r, s] = [v(f[i]!), v(t[i]!), v(t[k]!), v(f[k]!)]; b.quad(p, q, r, s, q.clone().sub(p).cross(r.clone().sub(p)).normalize(), colour, [0, 0, 0, 0, 0, 0, 0, 0]); }
  b.quad(v(t[0]!), v(t[3]!), v(t[2]!), v(t[1]!), UP, top, [0, 0, 0, 0, 0, 0, 0, 0]);
}
/** Half the width of the deck, and its height, at `t` from stern (0) to bow (1). */
interface Lines { long: number; wide: number; high: number; fine: number }
const beam = (l: Lines, t: number) => (l.wide / 2) * (t < 0.45 ? 0.86 + 0.14 * Math.sin((t / 0.45) * Math.PI * 0.5) : Math.cos(((t - 0.45) / 0.55) ** l.fine * Math.PI * 0.5)), sheer = (l: Lines, t: number) => l.high * (0.86 + 0.34 * t * t);
function hull(b: Builder, l: Lines, side: RGB): void {
  const N = 14, bands: [number, number, RGB][] = [[-0.35, 0.12, ANTIFOUL], [0.12, 0.8, side], [0.8, 0.88, CANVAS], [0.88, 1, side]];
  const at = (t: number, k: number, s: number): P => { const y = k < 0 ? k : k * sheer(l, t), flare = 0.72 + 0.28 * Math.max(0, k) ** 0.6, rake = t * (1 - 0.09 * (1 - Math.max(0, k))); return [(rake - 0.5) * l.long, y, s * Math.max(0.015, beam(l, t)) * flare]; };
  for (const [k0, k1, colour] of bands) for (const s of [-1, 1]) {
    const pos: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) { pos.push(...at(i / N, k0, s), ...at(i / N, k1, s)); if (i < N) { const q = i * 2; ix.push(...(s > 0 ? [q, q + 3, q + 1, q, q + 2, q + 3] : [q, q + 1, q + 3, q, q + 3, q + 2])); } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.computeVertexNormals(); b.add(g, colour);
    if (s > 0) b.quad(v(at(0, k0, -1)), v(at(0, k0, 1)), v(at(0, k1, 1)), v(at(0, k1, -1)), new Vector3(-1, 0, 0), colour, [0, 0, 0, 0, 0, 0, 0, 0]);
  }
  for (let i = 0; i < N; i++) { const [p, q] = [i / N, (i + 1) / N], e = (t: number, s: number, r: number): Vector3 => v([(t - 0.5) * l.long, sheer(l, t) - 0.04, s * beam(l, t) * r]); b.quad(e(p, -1, 1), e(p, 1, 1), e(q, 1, 1), e(q, -1, 1), UP, WHITE, [0, 0, 0, 0, 0, 0, 0, 0]); if (i < 4) { const y = 0.02; b.quad(e(p, -1, 0.72).setY(e(p, 1, 1).y + y), e(p, 1, 0.72).setY(e(p, 1, 1).y + y), e(q, 1, 0.72).setY(e(q, 1, 1).y + y), e(q, -1, 0.72).setY(e(q, 1, 1).y + y), UP, TEAK, [0, 0, 0, 0, 0, 0, 0, 0]); } }
}
/** Posts and a wire round the deck, from `from` to `to` of its length. */
function rail(b: Builder, l: Lines, from: number, to: number, high: number): void {
  const N = 6; for (const s of [-1, 1]) for (let i = 0; i <= N; i++) { const p = (k: number, y: number): P => { const t = from + ((to - from) * k) / N; return [(t - 0.5) * l.long, sheer(l, t) + y, s * beam(l, t) * 0.94]; }; bar(b, p(i, 0), p(i, high), 0.018, STEEL, 4); if (i < N) bar(b, p(i, high), p(i + 1, high), 0.016, STEEL, 4); }
}
export function sailboat(side: RGB): BufferGeometry {
  const b = new Builder(), l: Lines = { long: 11, wide: 3.4, high: 1.15, fine: 1.5 }; hull(b, l, side);
  block(b, [-1.7, 2.6, 0.98], [-1.5, 1.9, 0.8], 1.0, 1.62, WHITE); block(b, [-1.45, 1.9, 0.985], [-1.4, 1.75, 0.9], 1.22, 1.42, GLASS); // the coachroof and its long windows
  block(b, [-4.6, -1.8, 1.2], [-4.6, -1.8, 1.14], 1.0, 1.32, WHITE, TEAK); block(b, [-4.3, -1.8, 0.62], [-4.3, -1.8, 0.62], 1.31, 1.34, BLACK); // the cockpit
  const step: P = [0.9, 1.6, 0], head: P = [0.9, 15.6, 0]; bar(b, step, head, 0.075, STEEL, 7); bar(b, [0.85, 2.5, 0], [-4, 2.6, 0], 0.06, STEEL); bar(b, [0.7, 2.68, 0], [-3.9, 2.74, 0], 0.17, CANVAS, 7); // the sail, furled under its cover
  bar(b, [0.9, 8.8, -0.95], [0.9, 8.8, 0.95], 0.03, STEEL, 4);
  for (const [p, q] of [[head, [5.35, 1.5, 0]], [head, [-5.3, 1.1, 0]], ...[-1, 1].flatMap((s) => [[head, [0.9, 8.8, s * 0.95]], [[0.9, 8.8, s * 0.95], [0.7, 1.05, s * 1.6]], [[0.9, 8.6, 0], [0.3, 1.05, s * 1.6]]])] as [P, P][]) bar(b, p, q, 0.014, STEEL, 3);
  bar(b, [5.2, 1.6, 0], [1.3, 13.6, 0], 0.07, WHITE, 5); // the jib, rolled up on its stay
  block(b, [-2.9, -1.5, 1.05], [-2.6, -1.6, 0.95], 2.25, 2.4, CANVAS); for (const s of [-1, 1]) for (const x of [-2.8, -1.6]) bar(b, [x, 1.3, s], [x, 2.3, s], 0.02, STEEL, 4);
  rail(b, l, 0.03, 0.93, 0.6); return b.build();
}
export function motorboat(side: RGB): BufferGeometry {
  const b = new Builder(), l: Lines = { long: 11, wide: 3.7, high: 1.3, fine: 1.9 }; hull(b, l, side);
  block(b, [-3.3, 3.4, 1.42], [-3.2, 2.4, 1.3], 1.1, 1.75, WHITE); block(b, [-3.2, 2.35, 1.3], [-3.0, 1.0, 1.12], 1.75, 2.5, GLASS); block(b, [-3.6, 1.15, 1.34], [-3.6, 0.95, 1.28], 2.5, 2.64, WHITE); // the saloon, its raked glass, its roof
  for (const s of [-1, 1]) for (const x of [-2.9, -1.4, 0.1]) block(b, [x, x + 0.14, 0.06], [x, x + 0.14, 0.06], 1.75, 2.5, WHITE), b.box(x + 0.07, 1.75, s * 1.2, 0.14, 0.76, 0.2, WHITE);
  block(b, [-2.9, 0.3, 1.02], [-2.8, -0.1, 0.94], 2.64, 3.12, WHITE); block(b, [0.02, 0.2, 0.9], [-0.35, -0.25, 0.8], 3.1, 3.5, GLASS); b.box(-1.5, 3.1, 0, 0.6, 0.55, 1.3, [0.5, 0.45, 0.38]); // the flying bridge
  for (const s of [-1, 1]) { bar(b, [-2.7, 3.1, s * 0.9], [-2.2, 4.5, s * 0.8], 0.035, STEEL); bar(b, [-0.5, 3.1, s * 0.85], [-0.9, 4.5, s * 0.8], 0.03, STEEL); } block(b, [-2.7, -0.5, 1.0], [-2.6, -0.6, 0.92], 4.5, 4.6, CANVAS); bar(b, [-2.3, 4.6, 0.5], [-2.7, 7, 0.55], 0.014, WHITE, 3); b.tube(-1.6, 4.6, 0, 0.26, 0.2, WHITE, 0.22, 10);
  block(b, [-5.9, -5.4, 1.4], [-5.9, -5.4, 1.4], 0.25, 0.35, TEAK); rail(b, l, 0.5, 0.97, 0.62); return b.build();
}
