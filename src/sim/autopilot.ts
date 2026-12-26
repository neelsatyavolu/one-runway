// A plain controller that can run the airport alone: for tests, for the title screen, and to show
// what a sensible call would be. It plays by the rules but never cleverly.
import { commandsFor, give } from '../commands/commands.ts';
import { NM, wakeMiles, wakeSeconds, isHeavy } from './aircraft.ts';
import { farSide } from './exits.ts';
import { CONNECTORS, type Line, type RunwayEnd, crossings, direction, lineNamed, lineOf, onLine } from './network.ts';
import type { Plane } from './plane.ts';
import { RUNWAY_GAP, type World } from './world.ts';

/** Seconds before a landing on a crossing runway in which a takeoff still gets over it: 42 to be across, and the landing plane makes up its mind 9 before it is there. */
const OVER = 60;
export class Autopilot {
  private readonly world: World;
  private last = 0;
  /** The last plane sent off each runway. */
  private readonly sent = new Map<Line, Plane>();
  constructor(world: World) { this.world = world; }

  step(): void {
    const w = this.world;
    if (w.time - this.last < 1) return;
    this.last = w.time;
    for (const end of new Set([...w.flow.arrive, ...w.planes.filter((p) => p.phase === 'pattern' || p.phase === 'final').map((p) => p.rwy)])) this.bringIn(end); // some may still be on their way to a runway that has closed to others
    for (const p of w.planes) if ((p.phase === 'ready' && p.delay < 0) || (p.phase === 'taxiIn' && !p.routed)) {
      const open = w.taxiChoices(p).filter((c) => !w.routeBlocked(p, c.route)).sort((a, b) => this.queue(a.target) - this.queue(b.target))[0];
      if (open) give(w, p, 'taxi', open.id);
    }
    this.partMeetings();
    const crossed = new Set<Line>();
    for (const p of w.planes) if (canCross(w, p)) {
      const line = lineNamed(CONNECTORS[farSide(p)!.slice(2)]!.line); // everyone who waits goes across together
      if (crossed.has(line) || this.next(line).seconds > 38 && !w.occupants(undefined, line).length) { give(w, p, 'cross'); crossed.add(line); }
    }
    for (const end of new Set(w.flow.depart)) if (!crossed.has(lineOf(end))) this.sendOff(end);
  }
  /** Two about to meet: the one with further to go holds. */
  private partMeetings(): void {
    const w = this.world; for (const m of w.meetings.all) if (!m.giving) { const far = (i: 0 | 1) => m.s[i] - m.ways[i].s, p = w.plane(m.pair[far(0) > far(1) ? 0 : 1]); if (p && can(w, p, 'hold')) give(w, p, 'hold'); }
  }
  /** With several runways to leave from, planes go where fewer wait. */
  private queue(target: string): number { const w = this.world; return target.startsWith('H:') && w.flow.depart.length > 1 ? w.planes.filter((q) => !q.arrival && q.routed && q.phase !== 'climb' && q.rwy === w.endAt(target.slice(2))).length : 0; }
  bringIn(end: RunwayEnd): void {
    const w = this.world, inbound = w.planes.filter((p) => (p.phase === 'pattern' || p.phase === 'final') && p.rwy === end).sort((a, b) => toGo(a) - toGo(b));
    inbound.forEach((p, i) => {
      const lead = inbound[i - 1];
      if (lead) {
        const need = Math.max(3.4, wakeMiles(lead.type.wake, p.type.wake) + 0.4) * NM, gap = toGo(p) - toGo(lead);
        if (gap < need) {
          if (can(w, p, 'extend') && gap < need * 0.8) give(w, p, 'extend');
          else if (can(w, p, 'slow')) give(w, p, 'slow');
          if (can(w, lead, 'fast') && lead.speedMode === 'normal') give(w, lead, 'fast');
        }
      }
      if (i === 0 && p.phase === 'final' && !p.cleared && toGo(p) < 5 * NM) give(w, p, 'land');
    });
  }
  /** The next plane down that uses this runway or goes over it. */
  private next(line: Line): { seconds: number } {
    const w = this.world, over = new Set([line, ...crossings(line).map((c) => c.line)]);
    const times = w.planes.filter((p) => (p.phase === 'pattern' || p.phase === 'final') && over.has(lineOf(p.rwy)) && Math.abs(w.across(p)) < 1500).map((p) => toGo(p) / Math.max(p.v * 0.93, 50));
    return { seconds: Math.min(999, ...times) };
  }
  private sendOff(end: RunwayEnd): void {
    const w = this.world, line = lineOf(end), { seconds } = this.next(line), busy = w.occupants(undefined, line), last = this.sent.get(line) ?? null;
    const mine = w.planes.filter((p) => p.rwy === end && !p.arrival), roll = mine.find((p) => p.phase === 'roll' || p.phase === 'climb' && last === p);
    const room = !roll || (roll.phase === 'climb' && (onLine(line, roll.x, roll.z)[0] - (direction(end) === -1 ? line.length : 0)) * direction(end) > RUNWAY_GAP + 700);
    const lined = mine.find((p) => p.phase === 'lined' && !p.takeoff);
    const queue = mine.filter((p) => p.phase === 'holding').sort((a, b) => a.since - b.since);
    const wakeOk = (p: Plane) => w.rolls(p).every((r) => w.time - r.at > wakeSeconds(r.plane.type.wake, p.type.wake) + 1), clear = (p: Plane) => !w.acrossFrom(p);
    const send = (p: Plane, how: 'takeoff' | 'immediate') => { give(w, p, how); this.sent.set(line, p); };
    const crosser = w.planes.some((p) => canCross(w, p) && p.waiting > 40 && CONNECTORS[farSide(p)!.slice(2)]!.line === line.id);
    if (lined) { if (room && wakeOk(lined) && clear(lined) && seconds > (crossings(line).length ? OVER : 0) && !busy.some((q) => q !== lined)) send(lined, 'takeoff'); return; }
    const first = queue[0];
    if (!first || crosser) return;
    // nobody lands here: the next one waits on the runway itself for its gap
    if (!w.flow.arrive.some((e) => lineOf(e) === line)) { if (busy.every((q) => q.phase === 'roll')) give(w, first, 'lineup'); return; }
    const heavy = isHeavy(first.type.wake) ? 14 : 0;
    // while a landing plane is still slowing down, the next departure can already line up behind it
    const landing = busy.length === 1 && busy[0]!.phase === 'rollout' && busy[0]!.v < 60;
    if (landing && seconds > 86 + heavy && wakeOk(first)) give(w, first, 'lineup');
    else if (!busy.length && room && wakeOk(first) && clear(first)) {
      if (seconds > 80 + heavy) send(first, 'takeoff');
      else if (seconds > 66 && !heavy) send(first, 'immediate');
    }
  }
}
const can = (w: World, p: Plane, id: string): boolean => commandsFor(w, p).some((c) => c.id === id);
/** Waits to cross, and there is room for it on the other side: nobody is held up for one that could not go anyway. */
const canCross = (w: World, p: Plane): boolean => p.v < 0.3 && can(w, p, 'cross') && !w.blocks.blocker(`n:${farSide(p)!}`, p.id);
const toGo = (p: Plane): number => p.air!.threshold - p.air!.s;
