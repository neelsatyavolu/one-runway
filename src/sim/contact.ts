// Whether two planes touch.
import { lineOf } from './network.ts';
import type { Plane } from './plane.ts';
import { RUNWAY_GAP, type World } from './world.ts';

/** Would `p`, rolling on along its way, come up against `other` within `reach` metres? */
export function inTheWay(p: Plane, other: Plane, reach: number): boolean {
  const d = p.drive; if (!d) return false;
  const c = Math.cos(other.h), s = Math.sin(other.h), { nose, length, span } = other.type;
  for (let u = 0; u <= reach + p.type.nose; u += 5) {
    const q = d.path.at(Math.min(d.path.length, d.s + u)), t = Math.min(nose, Math.max(nose - length, (q.x - other.x) * c + (q.z - other.z) * s));
    if (Math.hypot(q.x - other.x - c * t, q.z - other.z - s * t) < span / 2 + 4) return true;
  }
  return false;
}

/** The plane `p` would run into if it kept its wheels rolling for `reach` metres, as seen from the cockpit. Planes at their gates have room of their own. */
export function bumps(p: Plane, others: readonly Plane[], reach: number): string | null {
  const middle = (x: number, z: number, h: number, q: Plane): [number, number] => { const l = q.type.nose - q.type.length / 2; return [x + Math.cos(h) * l, z + Math.sin(h) * l]; }, size = (q: Plane) => Math.max(q.type.length, q.type.span) / 2;
  const d = p.drive!, [px, pz] = middle(p.x, p.z, p.h, p);
  const near = others.filter((q) => { if (q === p || q.alt > 5 || q.phase === 'gate' || q.phase === 'parked') return false; const [x, z] = middle(q.x, q.z, q.h, q); return Math.hypot(x - px, z - pz) < size(p) + size(q) + reach + 2; });
  if (!near.length) return null;
  let h = p.h;
  for (let u = 2; u <= reach + 2; u += 2) {
    const q = d.path.at(Math.min(d.path.length, d.s + u)); h += (Math.sin(q.h - h) * 2) / p.type.wheelbase;
    const hit = near.find((o) => touching({ ...p, x: q.x, z: q.z, h }, o)); if (hit) return hit.id;
  }
  return null;
}

/** The arrival that would come up against `p` standing at (x, z) with this heading, somewhere on the rest of its way to its gate. */
export function comesPast(p: Plane, x: number, z: number, h: number, others: readonly Plane[]): Plane | undefined {
  const there = { ...p, x, z, h };
  return others.find((q) => {
    if (q === p || q.phase !== 'taxiIn' || !q.drive || Math.hypot(q.x - x, q.z - z) > 260) return false;
    const { path, s } = q.drive; let turn = q.h;
    for (let u = s; u <= path.length; u += 3) { const at = path.at(u); turn += (Math.sin(at.h - turn) * 3) / q.type.wheelbase; if (Math.hypot(at.x - x, at.z - z) < 90 && touching({ ...q, x: at.x, z: at.z, h: turn }, there)) return true; }
    return false;
  });
}

/** Bodies and wings, as a few points along each. */
export function touching(a: Plane, b: Plane): boolean {
  // most are nowhere near each other: circles round both settle it at once
  const la = a.type.nose - a.type.length / 2, lb = b.type.nose - b.type.length / 2, round = (p: Plane) => Math.hypot(p.type.length, p.type.span) / 2 + p.type.length * 0.055 + 2;
  if (Math.hypot(a.x + Math.cos(a.h) * la - b.x - Math.cos(b.h) * lb, a.z + Math.sin(a.h) * la - b.z - Math.sin(b.h) * lb) > round(a) + round(b)) return false;
  const body = (p: Plane): [number, number, number][] => {
    const c = Math.cos(p.h), s = Math.sin(p.h), out: [number, number, number][] = [];
    for (let t = 0; t <= 1; t += 0.125) { const l = p.type.nose - t * p.type.length; out.push([p.x + c * l, p.z + s * l, p.type.length * 0.055]); }
    for (const w of [-0.95, -0.65, -0.35, 0.35, 0.65, 0.95]) {
      const l = p.type.nose - p.type.length * (0.42 + Math.abs(w) * 0.16), q = (w * p.type.span) / 2, tip = Math.abs(w) > 0.9;
      out.push([p.x + c * l - s * q, p.z + s * l + c * q, tip ? p.type.span * 0.025 : 2]);
    }
    return out;
  };
  const A = body(a), B = body(b);
  return A.some(([x, z, r]) => B.some(([u, v, q]) => (x - u) * (x - u) + (z - v) * (z - v) < (r + q) * (r + q)));
}

/** Slower than this both are creeping past each other at an exit, which their crews see to, m/s. */
const SLOW = 4;
/** Two planes that have hit each other, one of them on a runway or low over it. */
export function struck(planes: readonly Plane[], onRunway: (p: Plane) => boolean, past: (a: Plane, b: Plane) => boolean = () => false): readonly [Plane, Plane] | null {
  for (const a of planes) {
    if (a.alt >= 60 || !(onRunway(a) || a.phase === 'final' || a.phase === 'goaround' || a.phase === 'climb')) continue;
    for (const b of planes) if (a !== b && Math.max(a.v, b.v) > SLOW && Math.abs(a.alt - b.alt) <= 11 && b.alt <= 60 && Math.hypot(a.x - b.x, a.z - b.z) <= 120 && touching(a, b) && !past(a, b)) return [a, b];
  }
  return null;
}
/** The departure a plane has just landed too close behind, if any. */
export function tooCloseBehind(w: World, p: Plane): { plane: Plane; metres: number } | null {
  const last = w.departures.get(lineOf(p.rwy)), q = last?.plane; if (!q || !w.planes.includes(q) || q.phase === 'roll' || w.time - last.at >= 70) return null;
  const metres = Math.hypot(q.x - p.x, q.z - p.z); return metres < RUNWAY_GAP ? { plane: q, metres } : null;
}
