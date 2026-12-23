// Whether two planes touch.
import type { Plane } from './plane.ts';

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

/** Bodies and wings, as a few points along each. */
export function touching(a: Plane, b: Plane): boolean {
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
  return A.some(([x, z, r]) => B.some(([u, v, q]) => Math.hypot(x - u, z - v) < r + q));
}
