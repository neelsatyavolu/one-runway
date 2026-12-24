// The camera's arithmetic, with nothing drawn: a point on the ground, and where the eye stands around it.
import { clamp, wrap } from '../sim/geom.ts';

/** yaw is the way the eye looks, tilt how far down it looks, far its distance from the point. */
export interface Orbit { x: number; y: number; z: number; far: number; yaw: number; tilt: number; fov: number }
export interface Point { x: number; y: number; z: number }

export const LIMITS = { near: 12, far: 14000, low: -0.4, high: 1.5, x: [-7000, 10000], z: [-5000, 5000] } as const;
/** Below this the eye would dig into the ground, so it stays put and looks up instead. */
const FLAT = 0.025;

export const held = (o: Orbit): Orbit => ({
  ...o, x: clamp(o.x, LIMITS.x[0], LIMITS.x[1]), z: clamp(o.z, LIMITS.z[0], LIMITS.z[1]),
  far: clamp(o.far, LIMITS.near, LIMITS.far), tilt: clamp(o.tilt, LIMITS.low, LIMITS.high), yaw: wrap(o.yaw),
});
export function eyeOf(o: Orbit): Point {
  const t = Math.max(FLAT, o.tilt), c = Math.cos(t) * o.far;
  return { x: o.x - Math.cos(o.yaw) * c, y: o.y + Math.sin(t) * o.far, z: o.z - Math.sin(o.yaw) * c };
}
export function lookOf(o: Orbit): Point {
  return { x: o.x, y: o.y + (o.tilt < FLAT ? Math.tan(FLAT - o.tilt) * o.far : 0), z: o.z };
}
/** The same eye looking the same way, but holding on to the ground it looks at rather than to something in the air. */
export function grounded(o: Orbit): Orbit {
  if (o.y < 12) return o;
  const e = eyeOf(o), tilt = Math.max(0.06, o.tilt), far = Math.min(LIMITS.far, (e.y - 2) / Math.sin(tilt)), c = Math.cos(tilt) * far;
  return { ...o, x: e.x + Math.cos(o.yaw) * c, y: e.y - Math.sin(tilt) * far, z: e.z + Math.sin(o.yaw) * c, far, tilt };
}
/** Standing at one spot and looking about: the view from there, holding on to the ground straight ahead or, near the skyline, the air before it. */
export function standing(eye: Point, yaw: number, tilt: number, fov: number): Orbit {
  const down = clamp(tilt, -0.35, 1.2), t = Math.max(FLAT, down), far = eye.y / Math.sin(Math.max(0.06, t)), c = Math.cos(t) * far;
  return { x: eye.x + Math.cos(yaw) * c, y: eye.y - Math.sin(t) * far, z: eye.z + Math.sin(yaw) * c, far, yaw: wrap(yaw), tilt: down, fov: clamp(fov, 7, 62) };
}
/** Slides over the ground: right and forward as seen on screen, in metres. */
export function slide(o: Orbit, right: number, forward: number): Orbit {
  const c = Math.cos(o.yaw), n = Math.sin(o.yaw);
  return held({ ...o, x: o.x + c * forward - n * right, z: o.z + n * forward + c * right });
}
export const turn = (o: Orbit, yaw: number, tilt: number): Orbit => held({ ...o, yaw: o.yaw + yaw, tilt: o.tilt + tilt });
/** Closer (by < 1) or further, keeping the ground under the pointer where it is. */
export function zoomAt(o: Orbit, by: number, at: Point | null): Orbit {
  const far = clamp(o.far * by, LIMITS.near, LIMITS.far), k = far / o.far;
  return held(at ? { ...o, far, x: at.x + (o.x - at.x) * k, z: at.z + (o.z - at.z) * k } : { ...o, far });
}
/** Part of the way from one view to another: k of 0 to 1. Distance changes evenly by eye, so by its logarithm. */
export function between(a: Orbit, b: Orbit, k: number): Orbit {
  const m = (p: number, q: number) => p + (q - p) * k;
  return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), far: Math.exp(m(Math.log(a.far), Math.log(b.far))), yaw: a.yaw + wrap(b.yaw - a.yaw) * k, tilt: m(a.tilt, b.tilt), fov: m(a.fov, b.fov) };
}
export const isOrbit = (v: unknown): v is Orbit =>
  !!v && typeof v === 'object' && (['x', 'y', 'z', 'far', 'yaw', 'tilt', 'fov'] as const).every((k) => Number.isFinite((v as Record<string, unknown>)[k]));

/** Buildings the eye must stay out of: outlines and their tops. */
export interface Block { p: readonly (readonly [number, number])[]; top: number; x0: number; x1: number; z0: number; z1: number }
export function block(p: readonly (readonly [number, number])[], top: number): Block {
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
  return { p, top, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
const inside = (p: Block['p'], x: number, z: number): boolean => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i]!, [bx, bz] = p[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};
/** The lowest the eye may be here: the ground, or over a roof when standing in or right beside a building. */
export function floorAt(blocks: readonly Block[], x: number, z: number, ground: number, margin = 3): number {
  let top = ground + 1.7;
  for (const b of blocks) {
    if (b.top + 2 <= top || x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) continue;
    if ([[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].some(([dx, dz]) => inside(b.p, x + dx!, z + dz!))) top = b.top + 2;
  }
  return top;
}
