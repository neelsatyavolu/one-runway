// How cars get about: each road is a set of lanes, and where one lane ends or meets another a car drives on along that one.
// Only where the map itself stops does a car leave it, and comes back in where another road enters.
import { midline, type Road } from './roads.ts';

/** From `at` along this lane a car can go on along `to`, from `s` there. */
export interface Fork { at: number; to: Lane; s: number }
export interface Lane { xs: Float32Array; ys: Float32Array; zs: Float32Array; ss: Float32Array; length: number; v: number; ends: Fork[]; exits: Fork[]; fed: boolean }
export interface Pose { x: number; y: number; z: number; dx: number; dy: number; dz: number }
/** A car on its lane; `from` is how far beside the lane, and turned from it, it was when it came onto it. */
export interface Driver { lane: Lane; s: number; v: number; i: number; from: Pose | null; run: number }

const WIDE = 3.5, CELL = 16, NEAR = 8, SAME_WAY = 0.35, SETTLE = 45, CORNER = 14, EXIT = 0.3;
const ease = (k: number): number => k * k * (3 - 2 * k);

/** Takes out the points where a line doubles back or turns on the spot, as the map's own lines do here and there. */
function unfold(line: [number, number, number][]): void {
  for (let i = 1; i < line.length - 1; ) {
    const [a, b, c] = [line[i - 1]!, line[i]!, line[i + 1]!], ax = b[0] - a[0], az = b[1] - a[1], bx = c[0] - b[0], bz = c[1] - b[1], A = Math.hypot(ax, az), B = Math.hypot(bx, bz);
    if (Math.min(A, B) < 2 || (ax * bx + az * bz) / (A * B) < 0.05) { line.splice(i, 1); i = Math.max(1, i - 1); } else i++;
  }
}
export function lanesOf(roads: readonly Road[], height: (x: number, z: number) => number): Lane[] {
  const out: Lane[] = [];
  for (const r of roads) for (const way of r.one ? [1] : [1, -1]) for (let k = 0; k < r.n; k++) {
    const pts = [...midline(r, 10)]; if (way < 0) pts.reverse();
    // keep right: one-way roads spread about their middle
    const off = (r.one ? k - (r.n - 1) / 2 : k + 0.5) * WIDE, n = pts.length; if (n < 3) continue;
    const line: [number, number, number][] = [];
    pts.forEach(([x, z, up], i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, q: [number, number, number] = [x - uz * off, z + ux * off, Math.max(height(x, z), -3.4) + up], last = line.at(-1);
      if (!last || (q[0] - last[0]) * ux + (q[1] - last[1]) * uz > 3) line.push(q); // on the inside of a sharp bend the lane would run back over itself
    });
    unfold(line); const m = line.length; if (m < 3) continue;
    const l: Lane = { xs: Float32Array.from(line, (q) => q[0]), ys: Float32Array.from(line, (q) => q[2]), zs: Float32Array.from(line, (q) => q[1]), ss: new Float32Array(m), length: 0, v: r.v, ends: [], exits: [], fed: false };
    for (let i = 1; i < m; i++) l.ss[i] = l.ss[i - 1]! + Math.hypot(l.xs[i]! - l.xs[i - 1]!, l.zs[i]! - l.zs[i - 1]!);
    l.length = l.ss[m - 1]!; out.push(l);
  }
  join(out); return out;
}

/** Finds, for every lane that begins or ends at another, the place where the two meet. */
function join(lanes: readonly Lane[]): void {
  const cells = new Map<string, [Lane, number][]>(), key = (x: number, z: number) => `${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`;
  for (const l of lanes) for (let i = 0; i < l.ss.length; i++) { const k = key(l.xs[i]!, l.zs[i]!), c = cells.get(k); if (c) c.push([l, i]); else cells.set(k, [[l, i]]); }
  /** The places on other lanes beside this pose that lead the same way, nearest first: one a lane. */
  const beside = (self: Lane, p: Pose): { lane: Lane; s: number; d: number }[] => {
    const best = new Map<Lane, { lane: Lane; s: number; d: number }>();
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const [lane, i] of cells.get(key(p.x + a * CELL, p.z + b * CELL)) ?? []) {
      if (lane === self) continue; const near = poseOn(lane, lane.ss[i]!), s = Math.max(0, Math.min(lane.length, lane.ss[i]! + (p.x - near.x) * near.dx + (p.z - near.z) * near.dz)), q = poseOn(lane, s), d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < NEAR && Math.abs(q.y - p.y) < 1.5 && q.dx * p.dx + q.dz * p.dz > SAME_WAY && d < (best.get(lane)?.d ?? Infinity)) best.set(lane, { lane, s, d });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  };
  for (const l of lanes) {
    const on = beside(l, poseOn(l, l.length)).filter((b) => b.lane.length - b.s > 20), starts = on.filter((b) => b.s < 12), to = starts.length ? starts.filter((b) => b.d < starts[0]!.d + 1.5) : on.slice(0, 1);
    for (const b of to) { l.ends.push({ at: l.length, to: b.lane, s: b.s }); if (b.s < 12) b.lane.fed = true; }
  }
  for (const l of lanes) if (!l.fed) { const b = beside(l, poseOn(l, 0)).find((q) => q.s > 20 && q.lane.length - q.s > 12); if (b) { b.lane.exits.push({ at: b.s, to: l, s: 0 }); l.fed = true; } }
}

/** Where a lane is at `s`, and which way it goes there. */
export function poseOn(l: Lane, s: number, hint = -1): Pose {
  let i = hint; if (i < 0) { i = 0; let hi = l.ss.length - 1; while (i < hi - 1) { const m = (i + hi) >> 1; if (l.ss[m]! <= s) i = m; else hi = m; } }
  const n = l.ss.length - 1, d = l.ss[i + 1]! - l.ss[i]! || 1, t = (s - l.ss[i]!) / d, k = Math.max(0, Math.min(1, t)), dx = l.xs[i + 1]! - l.xs[i]!, dy = l.ys[i + 1]! - l.ys[i]!, dz = l.zs[i + 1]! - l.zs[i]!;
  // it turns evenly from point to point, not all at once at each
  const a = Math.max(0, i - 1), b = Math.min(n, i + 2), da = l.ss[i + 1]! - l.ss[a]! || 1, db = l.ss[b]! - l.ss[i]! || 1;
  const hx = ((l.xs[i + 1]! - l.xs[a]!) / da) * (1 - k) + ((l.xs[b]! - l.xs[i]!) / db) * k, hz = ((l.zs[i + 1]! - l.zs[a]!) / da) * (1 - k) + ((l.zs[b]! - l.zs[i]!) / db) * k, L = Math.hypot(hx, hz) || 1;
  return { x: l.xs[i]! + dx * t, y: l.ys[i]! + dy * t, z: l.zs[i]! + dz * t, dx: hx / L, dy: dy / d, dz: hz / L };
}
/** Where a car is: on its lane, or still coming over onto it. */
export function poseOf(c: Driver): Pose {
  const p = poseOn(c.lane, c.s, c.i), f = c.from; if (!f) return p;
  const k = Math.min(1, c.run / SETTLE), u = 1 - ease(k), slope = (6 * k * (1 - k)) / SETTLE, h = Math.hypot(f.dx, f.dz) > 0.4 ? 1 - ease(Math.min(1, c.run / CORNER)) : u; // a corner is turned in a few metres, a lane met over many
  const dx = p.dx + f.dx * h - f.x * slope, dy = p.dy + f.dy * u - f.y * slope, dz = p.dz + f.dz * h - f.z * slope, L = Math.hypot(dx, dz) || 1;
  return { x: p.x + f.x * u, y: p.y + f.y * u, z: p.z + f.z * u, dx: dx / L, dy, dz: dz / L };
}
function go(c: Driver, f: Fork, over: number): void {
  const was = poseOf(c); c.lane = f.to; c.s = Math.min(f.to.length - 1, f.s + over); c.i = place(c.lane, c.s); const p = poseOn(c.lane, c.s, c.i);
  c.from = { x: was.x + was.dx * over - p.x, y: was.y - p.y, z: was.z + was.dz * over - p.z, dx: was.dx - p.dx, dy: was.dy - p.dy, dz: was.dz - p.dz }; c.run = 0;
}
const place = (l: Lane, s: number): number => { let i = 0; while (i < l.ss.length - 2 && l.ss[i + 1]! < s) i++; return i; };

/** Moves a car on. `entries` are the lanes that come in from beyond the map. `seen` tells which places are in view: it comes in elsewhere, if it can. True when it had to leave. */
export function drive(c: Driver, dt: number, entries: readonly Lane[], chance: () => number, seen: (x: number, y: number, z: number) => boolean = () => false): boolean {
  const was = c.s; c.v += Math.max(-3 * dt, Math.min(2 * dt, c.lane.v - c.v)); c.s += c.v * dt; if (c.from && (c.run += c.v * dt) >= SETTLE) c.from = null;
  for (const f of c.lane.exits) if (f.at > was && f.at <= c.s && chance() < EXIT) { const over = c.s - f.at; c.s = f.at; c.i = place(c.lane, c.s); go(c, f, over); return false; }
  if (c.s < c.lane.length) { while (c.i < c.lane.ss.length - 2 && c.lane.ss[c.i + 1]! < c.s) c.i++; return false; }
  const ends = c.lane.ends, over = c.s - c.lane.length; c.s = c.lane.length; c.i = c.lane.ss.length - 2;
  if (ends.length) { go(c, ends[Math.floor(chance() * ends.length)]!, over); return false; }
  for (let k = 0; k < 6 && entries.length; k++) { c.lane = entries[Math.floor(chance() * entries.length)]!; if (!seen(c.lane.xs[0]!, c.lane.ys[0]!, c.lane.zs[0]!)) break; }
  c.s = 0; c.i = 0; c.v = c.lane.v; c.from = null; return true;
}
