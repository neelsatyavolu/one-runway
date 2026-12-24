// Every taxiing plane looks out for the others: it takes the ground ahead, and brakes for whoever stands on it.
import { bumps } from './contact.ts';
import { reserve } from './drive.ts';
import type { Plane } from './plane.ts';
import { STEP, type World } from './world.ts';

/** Seconds two planes stand nose to nose before one squeezes by. */
const PATIENT = 25;

export class Lookout {
  private readonly world: World;
  constructor(world: World) { this.world = world; }
  /** Takes the ground ahead, and looks out for whoever is standing in the way of it. */
  look(p: Plane, tick: number): void {
    const w = this.world;
    if (tick % 4 !== 0 && p.v <= 15) return;
    reserve(p, { blocks: w.blocks, claims: w.claims, kept: w.kept });
    p.drive!.brakeFor = p.v < 15 ? bumps(p, w.planes, (p.v * p.v) / 1.7 + 4) : null;
    let q = p.drive!.brakeFor ? w.plane(p.drive!.brakeFor) : undefined; if (!q) { this.faced.delete(p.id); return; }
    const was = this.faced.get(p.id);
    if (was && was.t > PATIENT && w.plane(was.by)) { // it squeezes by that one, and by no other
      p.drive!.brakeFor = bumps(p, w.planes.filter((o) => o.id !== was.by), (p.v * p.v) / 1.7 + 4); q = p.drive!.brakeFor ? w.plane(p.drive!.brakeFor) : undefined; p.blockedBy = q?.id ?? was.by; return;
    }
    p.blockedBy = q.id;
    // two that wait for each other would stand there for good: after a while one squeezes by, the arrival if both could
    if (p.v < 0.1 && q.v < 0.1 && q.blockedBy === p.id && (q.drive?.brakeFor !== p.id || p.arrival && !q.arrival || p.arrival === q.arrival && p.id < q.id)) this.faced.set(p.id, { by: q.id, t: (was?.by === q.id ? was.t : 0) + STEP * 4 });
    else if (p.v > 0.1) this.faced.delete(p.id);
  }
  private readonly faced = new Map<string, { by: string; t: number }>(); // how long each has stood nose to nose, and with whom
}
