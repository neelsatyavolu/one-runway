// Plane geometry in the runway frame: x along the runway (0 at the 09 end), z south, metres.
export type P2 = readonly [number, number];

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const wrap = (a: number): number => {
  const t = (a + Math.PI) % (2 * Math.PI);
  return (t < 0 ? t + 2 * Math.PI : t) - Math.PI;
};
export const dist = (a: P2, b: P2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

export interface Pose { x: number; z: number; h: number }

/**
 * A smooth line to drive along. Corners of the given polyline are rounded. `s` is the distance along
 * the rounded line, `u` the distance along the original one; both only ever increase together, so
 * places marked on the original (junctions, hold lines) can be found on the rounded line.
 */
export class Path {
  readonly xs: number[] = [];
  readonly zs: number[] = [];
  readonly ss: number[] = [];
  readonly us: number[] = [];
  /** The way the line runs at each point: halfway between the pieces that meet there. */
  private readonly hs: number[] = [];
  /** 1 / turn radius at each point. */
  readonly bend: number[] = [];

  constructor(points: readonly P2[], radius = 30, step = 3) {
    const pts = points.filter((p, i) => i === 0 || dist(p, points[i - 1]!) > 0.05);
    if (pts.length < 2) throw new Error('a path needs two points');
    const u: number[] = [0];
    for (let i = 1; i < pts.length; i++) u.push(u[i - 1]! + dist(pts[i - 1]!, pts[i]!));
    this.push(pts[0]!, 0);
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1]!, b = pts[i]!, c = pts[i + 1]!;
      const la = dist(a, b), lc = dist(b, c);
      const da: P2 = [(b[0] - a[0]) / la, (b[1] - a[1]) / la], dc: P2 = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
      const turn = Math.abs(wrap(Math.atan2(dc[1], dc[0]) - Math.atan2(da[1], da[0])));
      if (turn < 0.02) { this.line(b, u[i]!, step); continue; }
      const cut = Math.min(radius * Math.tan(turn / 2), la * 0.49, lc * 0.49);
      const p0: P2 = [b[0] - da[0] * cut, b[1] - da[1] * cut], p1: P2 = [b[0] + dc[0] * cut, b[1] + dc[1] * cut];
      this.line(p0, u[i]! - cut, step);
      const n = Math.max(4, Math.ceil((turn * 180) / Math.PI / 7));
      const r = cut / Math.tan(turn / 2);
      const side = Math.sign(da[0] * dc[1] - da[1] * dc[0]);
      const h0 = Math.atan2(da[1], da[0]);
      const cx = p0[0] - Math.sin(h0) * r * side, cz = p0[1] + Math.cos(h0) * r * side;
      for (let k = 1; k <= n; k++) {
        const h = h0 + (side * turn * k) / n;
        this.push(k === n ? p1 : [cx + Math.sin(h) * r * side, cz - Math.cos(h) * r * side], u[i]! - cut + (2 * cut * k) / n);
      }
    }
    this.line(pts[pts.length - 1]!, u[u.length - 1]!, step);
    this.measureBends();
    for (let i = 0, n = this.xs.length; i < n; i++) { const a = this.piece(Math.max(0, i - 1)), b = this.piece(Math.min(n - 2, i)); this.hs.push(a + wrap(b - a) / 2); }
  }
  private piece(i: number): number { return Math.atan2(this.zs[i + 1]! - this.zs[i]!, this.xs[i + 1]! - this.xs[i]!); }

  private push(p: P2, u: number): void {
    const n = this.xs.length;
    if (n && Math.hypot(p[0] - this.xs[n - 1]!, p[1] - this.zs[n - 1]!) < 1e-4) return;
    this.ss.push(n ? this.ss[n - 1]! + Math.hypot(p[0] - this.xs[n - 1]!, p[1] - this.zs[n - 1]!) : 0);
    this.xs.push(p[0]); this.zs.push(p[1]); this.us.push(u);
  }

  private line(to: P2, u: number, step: number): void {
    const n = this.xs.length - 1, x = this.xs[n]!, z = this.zs[n]!, u0 = this.us[n]!;
    const d = Math.hypot(to[0] - x, to[1] - z), k = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= k; i++) this.push([lerp(x, to[0], i / k), lerp(z, to[1], i / k)], lerp(u0, u, i / k));
  }

  private measureBends(): void {
    const n = this.xs.length;
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) { this.bend.push(0); continue; }
      const h0 = Math.atan2(this.zs[i]! - this.zs[i - 1]!, this.xs[i]! - this.xs[i - 1]!);
      const h1 = Math.atan2(this.zs[i + 1]! - this.zs[i]!, this.xs[i + 1]! - this.xs[i]!);
      this.bend.push(Math.abs(wrap(h1 - h0)) / Math.max(0.5, (this.ss[i + 1]! - this.ss[i - 1]!) / 2));
    }
  }

  get length(): number { return this.ss[this.ss.length - 1]!; }

  /** Index of the last point at or before the value, in an increasing list. */
  private static find(list: readonly number[], v: number): number {
    let lo = 0, hi = list.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (list[m]! <= v) lo = m; else hi = m; }
    return lo;
  }

  /** Position and heading at `s`; beyond either end the line runs straight on. */
  at(s: number): Pose {
    const i = Math.min(Path.find(this.ss, s), this.xs.length - 2);
    const L = this.ss[i + 1]! - this.ss[i]!, t = (s - this.ss[i]!) / L;
    const dx = this.xs[i + 1]! - this.xs[i]!, dz = this.zs[i + 1]! - this.zs[i]!;
    // the heading turns evenly from point to point; a line of short straight pieces would snap at each one
    const h = this.hs[i]!, k = clamp(t, 0, 1);
    return { x: this.xs[i]! + dx * t, z: this.zs[i]! + dz * t, h: wrap(h + wrap(this.hs[i + 1]! - h) * k) };
  }

  indexAt(s: number): number { return Path.find(this.ss, s); }

  /** The distance along the rounded line of a place on the original line. */
  sOf(u: number): number {
    const i = Math.min(Path.find(this.us, u), this.us.length - 2);
    const du = this.us[i + 1]! - this.us[i]!;
    return this.ss[i]! + (du > 1e-9 ? ((u - this.us[i]!) / du) * (this.ss[i + 1]! - this.ss[i]!) : 0);
  }
}

/** Shortest distance from a point to a segment. */
export function pointToSegment(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz;
  const t = L ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
