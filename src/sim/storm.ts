// Lightning. When and where it strikes follows from the shift's seed and its clock alone, so that a replay has the same storm.
import { CODE } from './airport.ts';
import type { World } from './world.ts';

/** `at`: by the shift's clock, in seconds; `way`: which way from the field, in radians; `far`: how many metres off. */
export interface Strike { at: number; way: number; far: number; seed: number }
/** At most one strike in each stretch of so many seconds. */
const SLOT = 20;
/** The coast has rain, but hardly ever a thunderstorm. */
export const STORMY = CODE === 'katl';

function dice(seed: number): () => number {
  let n = seed >>> 0 || 1;
  return () => { n = (n + 0x6d2b79f5) >>> 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** What strikes after `from` and up to `to`, with so much rain. */
export function strikes(seed: number, rain: number, from: number, to: number): Strike[] {
  const often = Math.min(0.8, (rain - 0.55) * 2.4), all: Strike[] = [];
  if (!STORMY || often <= 0) return all;
  for (let slot = Math.floor(from / SLOT); slot <= Math.floor(to / SLOT); slot++) {
    const next = dice(Math.imul(seed + 1, 73856093) ^ Math.imul(slot + 1, 19349663)), strikesNow = next() < often, at = (slot + next()) * SLOT, way = next() * Math.PI * 2, far = 2200 + 7000 * next() ** 0.7;
    if (strikesNow && at > from && at <= to) all.push({ at, way, far, seed: slot });
  }
  return all;
}

/** Notices each strike once. A jump in the clock, as when a replay is wound back, brings none. */
export class Watch {
  private world: World | null = null; private seen = 0;
  /** The clock did not simply run on: what began before no longer counts. */
  jumped = false;
  look(w: World): Strike | undefined {
    const from = w === this.world ? this.seen : w.clock; this.jumped = w !== this.world || w.clock < from || w.clock - from > 5; this.world = w; this.seen = w.clock;
    return !this.jumped ? strikes(w.skySeed, w.sky.rain, from, w.clock)[0] : undefined;
  }
}
