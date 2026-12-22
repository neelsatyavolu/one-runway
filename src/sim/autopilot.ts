// A plain controller that can run the airport alone: for tests, for the title screen, and to show
// what a sensible call would be. It plays by the rules but never cleverly.
import { commandsFor, give } from '../commands/commands.ts';
import { NM, wakeMiles, wakeSeconds } from './aircraft.ts';
import { RUNWAY } from './network.ts';
import type { Plane } from './plane.ts';
import { RUNWAY_GAP, type World } from './world.ts';

export class Autopilot {
  private readonly world: World;
  private last = 0;
  private lastRoll: { plane: Plane; at: number } | null = null;
  constructor(world: World) { this.world = world; }

  step(): void {
    const w = this.world;
    if (w.time - this.last < 1) return;
    this.last = w.time;
    const can = (p: Plane, id: string) => commandsFor(w, p).some((c) => c.id === id);
    const toGo = (p: Plane) => p.air!.threshold - p.air!.s;
    const inbound = w.planes.filter((p) => p.phase === 'pattern' || p.phase === 'final').sort((a, b) => toGo(a) - toGo(b));
    inbound.forEach((p, i) => {
      const lead = inbound[i - 1];
      if (lead) {
        const need = Math.max(3.4, wakeMiles(lead.type.wake, p.type.wake) + 0.4) * NM, gap = toGo(p) - toGo(lead);
        if (gap < need) {
          if (can(p, 'extend') && gap < need * 0.8) give(w, p, 'extend');
          else if (can(p, 'slow')) give(w, p, 'slow');
          if (can(lead, 'fast') && lead.speedMode === 'normal') give(w, lead, 'fast');
        }
      }
      if (i === 0 && p.phase === 'final' && !p.cleared && toGo(p) < 5 * NM) give(w, p, 'land');
    });
    const next = inbound.find((p) => Math.abs(p.z) < 1500);
    const seconds = next ? toGo(next) / Math.max(next.v * 0.93, 50) : 999;
    const busy = w.occupants();
    for (const p of w.planes) {
      if ((p.phase === 'ready' && p.delay < 0) || (p.phase === 'taxiIn' && !p.routed)) {
        const open = w.taxiChoices(p).find((c) => !w.routeBlocked(p, c.route));
        if (open) give(w, p, 'taxi', open.id);
      }
      if (can(p, 'cross') && p.v < 0.3 && seconds > 38 && !w.occupants().length) { give(w, p, 'cross'); return; }
    }
    const roll = w.planes.find((p) => p.phase === 'roll' || p.phase === 'climb' && this.lastRoll?.plane === p);
    const room = !roll || (roll.phase === 'climb' && Math.abs(roll.x - (w.end === '27' ? RUNWAY.length : 0)) > RUNWAY_GAP + 700);
    const lined = w.planes.find((p) => p.phase === 'lined' && !p.takeoff);
    const queue = w.planes.filter((p) => p.phase === 'holding').sort((a, b) => a.since - b.since);
    const wakeOk = (p: Plane) => !this.lastRoll || w.time - this.lastRoll.at > wakeSeconds(this.lastRoll.plane.type.wake, p.type.wake) + 1;
    const send = (p: Plane) => { give(w, p, 'takeoff'); this.lastRoll = { plane: p, at: w.time }; };
    const crosser = w.planes.some((p) => can(p, 'cross') && p.v < 0.3 && p.waiting > 40);
    if (lined) { if (room && wakeOk(lined) && !busy.some((q) => q !== lined)) send(lined); return; }
    const first = queue[0];
    if (!first || crosser) return;
    const heavy = first.type.wake === 'heavy' ? 14 : 0;
    // while a landing plane is still slowing down, the next departure can already line up behind it
    const landing = busy.length === 1 && busy[0]!.phase === 'rollout' && busy[0]!.v < 60;
    if (landing && seconds > 82 + heavy && wakeOk(first)) give(w, first, 'lineup');
    else if (!busy.length && room && wakeOk(first)) {
      if (seconds > 74 + heavy) send(first);
      else if (seconds > 60 && !heavy) { give(w, first, 'immediate'); this.lastRoll = { plane: first, at: w.time }; }
    }
  }
}
