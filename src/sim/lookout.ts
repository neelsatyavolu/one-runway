// Every taxiing plane looks out for the others: it takes the ground ahead, and brakes for whoever stands on it.
import { bumps, touching } from './contact.ts';
import { reserve } from './drive.ts';
import { dist } from './geom.ts';
import { CONNECTORS } from './network.ts';
import type { Plane } from './plane.ts';
import { STEP, type World } from './world.ts';

/** Seconds two planes stand nose to nose before one squeezes by. */
const PATIENT = 25;

/** Metres from its hold line in which a plane stands in an exit. */
const IN_EXIT = 150;
const inExit = (w: World, exit: string, q: Plane): boolean => q.v < 3 && q.alt < 5 && dist(CONNECTORS[exit]!.hold, [q.x, q.z]) < IN_EXIT && !w.onRunway(q);

/** Whom a plane stands nose to nose with and for how long, and those it has been let past. */
interface Standoff { by: string; t: number; past: Set<string> }

export class Lookout {
  private readonly world: World;
  private readonly faced = new Map<string, Standoff>();
  constructor(world: World) { this.world = world; }
  /** Is one of them squeezing by the other, off the runway after a long wait? */
  past(a: Plane, b: Plane): boolean { return !!this.faced.get(a.id)?.past.has(b.id) || !!this.faced.get(b.id)?.past.has(a.id); }
  /** Takes the ground ahead, and looks out for whoever is standing in the way of it. */
  look(p: Plane, tick: number): void {
    const w = this.world;
    if (tick % 4 !== 0 && p.v <= 15) return;
    p.stood = p.v < 0.1 ? (p.stood ?? 0) + STEP * 4 : 0;
    reserve(p, { blocks: w.blocks, claims: w.claims, kept: w.kept });
    const reach = (p.v * p.v) / 1.7 + 4, was = this.faced.get(p.id), fast = p.v >= 15;
    // who is on the runway is the tower's business; anyone standing in the exit ahead the crew sees from afar, and slows down in time
    const scan = (past?: Set<string>) => (!fast ? bumps(p, past?.size ? w.planes.filter((q) => !past.has(q.id)) : w.planes, reach) : p.phase === 'rollout' && p.exit ? bumps(p, w.planes.filter((q) => inExit(w, p.exit!, q)), reach) : null);
    if (fast && tick % 10) return; // twice a second is enough from there
    p.drive!.brakeFor = scan(was?.past);
    const q = p.drive!.brakeFor ? w.plane(p.drive!.brakeFor) : undefined;
    if (!q) { if (was && !scan() && ![...was.past].some((id) => { const o = w.plane(id); return o && touching(p, o); })) this.faced.delete(p.id); return; } // clear of all it was let past
    p.blockedBy = q.id;
    // one with its tail still over the runway cannot make room, and someone may be landing behind it: the other goes round its nose at once
    const stuck = w.onRunway(q);
    // two that wait for each other would stand there for good: after a while one squeezes by, the arrival if both could
    const both = !w.onRunway(p) && p.v < 0.1 && q.v < 0.1 && q.blockedBy === p.id && (q.drive?.brakeFor !== p.id || stuck || p.arrival && !q.arrival || p.arrival === q.arrival && p.id < q.id);
    const past = was?.past ?? new Set<string>(), t = was?.by !== q.id || p.v > 0.1 ? 0 : was.t + (both ? STEP * 4 : 0);
    this.faced.set(p.id, t > (stuck ? 5 : PATIENT) ? { by: '', t: 0, past: new Set([...past, q.id]) } : { by: q.id, t, past });
  }
}
