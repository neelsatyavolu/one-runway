// Every taxiing plane looks out for the others: it takes the ground ahead, and brakes for whoever stands on it.
import { bumps } from './contact.ts';
import { reserve } from './drive.ts';
import type { Plane } from './plane.ts';
import { STEP, type World } from './world.ts';

/** Seconds two planes stand nose to nose before one squeezes by. */
const PATIENT = 25;

/** Whom a plane stands nose to nose with and for how long, and those it has been let past. */
interface Standoff { by: string; t: number; past: Set<string> }

export class Lookout {
  private readonly world: World;
  private readonly faced = new Map<string, Standoff>();
  constructor(world: World) { this.world = world; }
  /** Takes the ground ahead, and looks out for whoever is standing in the way of it. */
  look(p: Plane, tick: number): void {
    const w = this.world;
    if (tick % 4 !== 0 && p.v <= 15) return;
    reserve(p, { blocks: w.blocks, claims: w.claims, kept: w.kept });
    const reach = (p.v * p.v) / 1.7 + 4, was = this.faced.get(p.id), scan = (past?: Set<string>) => (p.v < 15 ? bumps(p, past?.size ? w.planes.filter((q) => !past.has(q.id)) : w.planes, reach) : null);
    p.drive!.brakeFor = scan(was?.past);
    const q = p.drive!.brakeFor ? w.plane(p.drive!.brakeFor) : undefined;
    if (!q) { if (was && !scan()) this.faced.delete(p.id); return; } // clear of all it was let past
    p.blockedBy = q.id;
    // two that wait for each other would stand there for good: after a while one squeezes by, the arrival if both could
    const both = p.v < 0.1 && q.v < 0.1 && q.blockedBy === p.id && (q.drive?.brakeFor !== p.id || p.arrival && !q.arrival || p.arrival === q.arrival && p.id < q.id);
    const past = was?.past ?? new Set<string>(), t = was?.by !== q.id || p.v > 0.1 ? 0 : was.t + (both ? STEP * 4 : 0);
    this.faced.set(p.id, t > PATIENT ? { by: '', t: 0, past: new Set([...past, q.id]) } : { by: q.id, t, past });
  }
}
