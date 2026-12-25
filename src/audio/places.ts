// The sounds that belong to a place: how much of each background is heard from where the ear is.
import { CODE } from '../sim/airport.ts';
import { LINES, onLine } from '../sim/network.ts';

export interface Ear { x: number; y: number; z: number; rx: number; rz: number; inside: boolean }
export type Bed = 'wind' | 'road' | 'water' | 'ramp' | 'field' | 'night' | 'rain';
const noises = (await (CODE === 'katl' ? import('../../data/katl/noises.json', { with: { type: 'json' } }) : import('../../data/ksfo/noises.json', { with: { type: 'json' } }))).default as { road: number[][]; shore: number[][] };
/** Metres over the ground from the ear to the road, the shore, the runways and the crickets. */
interface Away { road: number; shore: number; field: number; night: number }

const sanDiego = ({ x, z }: Ear): Away => ({
  road: Math.min(Math.abs(z - 440), Math.abs(z + 720)), shore: Math.max(0, Math.min(660 - z, x + 230)), field: Math.max(0, Math.abs(z) - 250) + Math.max(0, -x, x - 2865),
  night: z > 0 ? Math.max(0, 460 - z, z - 860) : Math.max(0, z + 260), // in the planting on either side
});
const nearest = (points: readonly number[][], { x, z }: Ear): number => { let d = Infinity; for (const p of points) d = Math.min(d, Math.hypot(p[0]! - x, p[1]! - z)); return Math.max(0, d - 40); }; // a point stands for the stretch around it
/** Where the freeways run and, at San Francisco, the bay along the other three sides. */
function surveyed(ear: Ear): Away {
  const road = nearest(noises.road, ear), shore = nearest(noises.shore, ear);
  const field = Math.min(...LINES.map((l) => { const [s, off] = onLine(l, ear.x, ear.z); return Math.max(0, Math.abs(off) - 250) + Math.max(0, -s, s - l.length); }));
  return { road, shore, field, night: Math.min(road, shore) }; // in the verges and the marsh
}
const away = CODE === 'ksan' ? sanDiego : surveyed;

export function places(ear: Ear, humming: number, dark = 0, rain = 0): Record<Bed, number> {
  const near = (d: number, by: number) => 1 / (1 + (Math.hypot(d, Math.max(0, ear.y)) / by) ** 2), hush = ear.inside ? 0.25 : 1, a = away(ear);
  return { wind: hush * (0.25 + Math.min(1, ear.y / 220) * 0.75), road: hush * near(a.road, 70), water: hush * near(a.shore, 90), ramp: hush * humming, field: hush * near(a.field, 500), night: dark * hush * near(a.night, 150) * (1 - Math.min(1, rain * 4)), rain: Math.sqrt(rain) * (ear.inside ? 0.45 : 1 / (1 + (ear.y / 500) ** 2)) };
}
