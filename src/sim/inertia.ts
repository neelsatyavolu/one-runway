// Nothing this heavy starts, stops, tips or nods at once. Speeds change by a pull that itself builds up and dies away,
// and the nose and the wings swing to where they are wanted like something on a damped spring.
import { clamp } from './geom.ts';
import type { Plane } from './plane.ts';

/** Seconds by which a crew looks ahead of a change of speed, and in which it closes what is left of one. */
export const LAG = 0.6;
/** Metres before a stop from which the brakes are let go little by little. */
const SOFT = 3;

/** The speed from which braking brings a plane to rest in this many metres, with the last of them softer and softer. */
export function stopping(brake: number, gap: number): number {
  if (gap <= 0) return 0;
  const soft = Math.min(SOFT, 14 * brake * brake + 1); // a tug's few inches a second need less room for it
  return gap < soft ? Math.sqrt((2 * brake * soft / 1.4) * (gap / soft) ** 1.4) : Math.sqrt(2 * brake * (gap - soft + soft / 1.4));
}
/** Changes the pull on the plane towards the wanted one, no faster than `jerk`, and the speed with it. */
export function pull(p: Plane, want: number, jerk: number, dt: number): void {
  const now = p.pull ?? 0;
  p.pull = now + clamp(want - now, -jerk * dt, jerk * dt);
  p.v += p.pull * dt;
  if (p.v < 0) { p.v = 0; p.pull = 0; }
}
export const halt = (p: Plane): void => { p.v = 0; p.pull = 0; };

/** One step of a swing that ends at `want` without passing it; `slow`: seconds it lags behind. */
const swing = (at: number, rate: number, want: number, slow: number, dt: number): [number, number] => {
  const k = 2 / slow, r = rate + (k * k * (want - at) - 2 * k * rate) * dt; return [at + r * dt, r];
};
export function nod(p: Plane, want: number, slow: number, dt: number): void { [p.pitch, p.nodding] = swing(p.pitch, p.nodding ?? 0, want, slow, dt); }
export function bank(p: Plane, want: number, slow: number, dt: number): void { [p.roll, p.tipping] = swing(p.roll, p.tipping ?? 0, want, slow, dt); }
