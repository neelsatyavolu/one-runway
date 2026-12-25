// The simulation moves in steps, twenty a second; the screen draws far more often. This is the world as it
// is drawn: every plane part of the way from its last step to its newest, in place, heading, bank and pitch.
// Everything drawn reads the same one, so nothing shakes against anything else.
import { wrap } from './sim/geom.ts';
import type { Plane } from './sim/plane.ts';
import { STEP, type World } from './sim/world.ts';

const NUMBERS = ['x', 'z', 'alt', 'pitch', 'roll', 'v', 'climb', 'steer', 'gear', 'flaps', 'spoilers', 'reverse', 'pull'] as const;
type Pose = Record<(typeof NUMBERS)[number] | 'h', number>;
/** Further than this in one step is a new place, not a movement. */
const LEAP = 12;

export class Eased {
  readonly world: World;
  private readonly real: World; private before = new Map<string, Pose>(); private at = -1;
  private ghosts = new Map<string, Plane>();
  constructor(real: World) {
    this.real = real;
    this.world = Object.create(real, { planes: { value: real.planes, writable: true }, time: { value: real.time, writable: true } }) as World;
  }
  /** Call just before each step. */
  keep(): void {
    this.at = this.real.time;
    this.before = new Map(this.real.planes.map((p) => [p.id, { ...Object.fromEntries(NUMBERS.map((k) => [k, p[k] ?? 0])), h: p.h } as Pose]));
  }
  /** k: how much of a step has gone by since the newest one, 0 to 1. */
  show(k: number): void {
    const w = this.world as unknown as { planes: Plane[]; time: number }, fresh = this.real.time - this.at < STEP * 1.5, old = this.ghosts;
    this.ghosts = new Map();
    w.time = this.real.time - (fresh ? (1 - k) * STEP : 0);
    w.planes = this.real.planes.map((p) => {
      let g = old.get(p.id); if (!g || Object.getPrototypeOf(g) !== p) g = Object.create(p) as Plane;
      this.ghosts.set(p.id, g);
      const a = fresh ? this.before.get(p.id) : undefined, near = a && Math.hypot(p.x - a.x, p.z - a.z) < LEAP;
      for (const n of NUMBERS) g[n] = near ? a[n] + ((p[n] ?? 0) - a[n]) * k : p[n] ?? 0;
      g.h = near ? wrap(a.h + wrap(p.h - a.h) * k) : p.h;
      return g;
    });
  }
}
