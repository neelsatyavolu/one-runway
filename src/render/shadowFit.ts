// How the shadow map is laid over the ground: on the wedge of it that is in view, and finer the nearer the camera. Everything is first slid
// along the light onto the ground, so a shadow has its place on the map where it falls, wherever the thing stands that throws it. All the
// points of one ray of light share their place and their scale, which keeps their depths in order.
import type { Shade } from './scatter.ts';

export interface P3 { x: number; y: number; z: number }
/** `to` maps the world to the map's clip space, row by row; `fine` is the width of a grain close by, in metres. */
export interface Fit { to: number[]; fine: number; grain(x: number, y: number, z: number, r: number): number; shade: Shade }
/** Nothing stands higher than TOP or deeper than FOOT; roofs up to ROOF get shadows too where only they are in view. */
const TOP = 420, FOOT = -30; export const DEPTH = TOP - FOOT;
const ROOF = 30, NARROW = 25, KEEN = 0.65, MOST = 10;

/** `rays`: which way the four corners of the view point. `out`: how far shadows are drawn. `size`: grains across the map. */
export function fitShadow(eye: P3, rays: readonly P3[], heading: { x: number; z: number }, light: P3, out: number, size: number, reversed: boolean): Fit {
  const up = Math.max(0.03, light.y), kx = light.x / up, kz = light.z / up, { x: ax, z: az } = heading;
  const slide = (p: P3): [number, number] => { const x = p.x - kx * p.y - eye.x, z = p.z - kz * p.y - eye.z; return [x * ax + z * az, z * ax - x * az]; }; // ahead of the eye, and to its right
  const seen: [number, number, number][] = [], add = (p: P3) => { const [s, t] = slide(p); seen.push([s, t, Math.max(NARROW, Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z))]); };
  for (const y of [0, ROOF]) {
    if (eye.y < y + 5) add({ x: eye.x, y: Math.min(y, eye.y), z: eye.z });
    for (const r of rays) { const flat = Math.hypot(r.x, r.z) || 1e-6, hit = (y - eye.y) / r.y, k = hit > 0 && hit * flat < out ? hit : out / flat; add({ x: eye.x + r.x * k, y, z: eye.z + r.z * k }); }
  }
  let from = Infinity, to = -Infinity, near = Infinity, far = 0;
  for (const [s, , d] of seen) { from = Math.min(from, s); to = Math.max(to, s); near = Math.min(near, d); far = Math.max(far, d); }
  const pad = (to - from) * 0.01 + 1; from -= pad; to += pad;
  const long = to - from, keen = Math.min(MOST, (far / near) ** KEEN), grow = (keen - 1) / long, scale = (s: number) => 1 + (s - from) * grow;
  let half = 1; for (const [s, t] of seen) half = Math.max(half, (Math.abs(t) / scale(s)) * 1.02);
  // rows over (ahead, right, height, 1)
  const o = -(eye.x * ax + eye.z * az), q = -(eye.z * ax - eye.x * az), row = (s: number, t: number, y: number, one: number): number[] => [s * ax - t * az, -(s * ax - t * az) * kx - (s * az + t * ax) * kz + y, s * az + t * ax, s * o + t * q + one];
  const rise = (keen + 1) / long, tall = DEPTH;
  const m = [row(0, 1 / half, 0, 0), row(rise, 0, 0, -1 - from * rise), reversed ? row(0, 0, 1 / tall, -FOOT / tall) : row(0, 0, -2 / tall, 1 + (2 * FOOT) / tall), row(grow, 0, 0, 1 - from * grow)].flat();
  const fine = (Math.max(2 * half, long / keen)) / size, stretch = Math.hypot(1, kx, kz);
  return {
    to: m, fine,
    grain: (x, y, z, r) => { const [s] = slide({ x, y, z }); return fine * Math.max(1, scale(Math.max(from, s - r * stretch))); },
    shade: (x, y, z, r) => { const [s, t] = slide({ x, y, z }), w = r * stretch; return s > from - w && s < to + w && Math.abs(t) < half * Math.max(1, scale(Math.min(to, s + w))) + w; },
  };
}
