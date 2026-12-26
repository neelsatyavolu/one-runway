// Two taxiing planes whose ways cross. One behind the other, nose to nose, at a gate or in the line for the runway, crews sort it out;
// out on the taxiways the controller has to hold one of them. If nobody does, one crew sees the other late and stands on the brakes.
import { touching } from './contact.ts';
import { LATE, claimOf, room } from './drive.ts';
import { headOn } from './headon.ts';
import { type Drive, type Plane, tailLength } from './plane.ts';
import { STEP, type World } from './world.ts';

/** `at` and `s`: when they would touch, and how far along each way. `giving`: the one told to hold. */
export interface Meeting { pair: readonly [string, string]; ways: readonly [Drive, Drive]; at: number; s: readonly [number, number]; giving: string | null; since: number }

/** Seconds of warning: with less of it the crews see to it themselves. */
const SOON = 10, FAR = 32;
/** Metres each still has to go: room to stop gently. And metres left after the crossing: not where planes wait for a runway, nor at a gate. */
const ROOM = 55, END = 60;
/** Seconds between looks at where they are heading. */
const LOOK = 0.5;
/** Looks by which one may be there before the other and still be in its way. */
const SLACK = 5;
/** Seconds after which a plane that was held goes on whatever happened, and with both standing still. */
const ENOUGH = 100, STILL = 12;
/** m/s below which nobody notices a late stop, and what one costs. */
const CREEP = 3, COST = -60;

export class Meetings {
  all: Meeting[] = [];
  private readonly world: World;
  constructor(world: World) { this.world = world; }

  private of(id: string): Meeting | undefined { return this.all.find((m) => m.pair.includes(id)); }
  /** The plane this one will meet, for as long as neither is held. */
  with(id: string): string | null { const m = this.of(id); return !m || m.giving ? null : m.pair[0] === id ? m.pair[1] : m.pair[0]; }
  /** Seconds until they touch. */
  left(m: Meeting): number { return m.at - this.world.time; }

  step(tick: number): void {
    const look = tick % (LOOK / STEP) === 0; if (look) this.stopped(); else if (!this.all.length) return;
    this.all = this.all.filter((m) => this.goesOn(m, look) || void this.see(m));
    if (look && !this.world.scenario.assist && !this.world.helped && this.world.turning === null) this.find();
  }
  /** Both crews have their eyes on each other again. */
  private see(m: Meeting): void { for (const id of m.pair) { const p = this.world.plane(id); if (p) p.late = false; } }
  private goesOn(m: Meeting, look: boolean): boolean {
    const w = this.world, a = w.plane(m.pair[0]), b = w.plane(m.pair[1]);
    if (!a || !b || (w.helped && !m.giving) || a.drive !== m.ways[0] || b.drive !== m.ways[1]) { const g = m.giving ? w.plane(m.giving) : undefined; if (g) g.holdPosition = false; return false; }
    if (m.giving) {
      const i = m.giving === a.id ? 0 : 1, giver = i ? b : a, other = i ? a : b, past = other.drive!.s - tailLength(other) > m.s[i ? 0 : 1] + 12;
      if (!giver.holdPosition) return false;
      if (!past && w.time - m.since < (other.v < 0.1 && giver.v < 0.1 ? STILL : ENOUGH)) return true;
      if (past) w.note('note', [giver.id, other.id], `${giver.id} held for ${other.id}`, 30);
      giver.holdPosition = false; return false;
    }
    if (a.holdPosition || b.holdPosition) { m.giving = a.holdPosition ? a.id : b.id; m.since = w.time; this.see(m); return true; }
    for (const [p, q] of [[a, b], [b, a]] as const) {
      p.late = !!p.blockedBy && waitsFor(p, q);
      if (p.v < CREEP || !(p.drive!.brakeFor === q.id || (p.late && room(p) < (p.v * p.v) / (2 * LATE) + p.v * 0.4))) continue;
      w.warn('conflict', [p.id, q.id], `${p.id} braked hard for ${q.id}`, COST, 60); this.see(m); p.late = true; this.hard.add(p.id); return false;
    }
    if (!look) return true;
    const again = forecast(ahead(a), ahead(b)); if (!again) return a.blockedBy === b.id || b.blockedBy === a.id;
    m.at = w.time + again.t; m.s = again.s; return true;
  }
  /** Planes that are braking late, until they have stopped or the way is free. */
  private readonly hard = new Set<string>();
  private stopped(): void { for (const id of this.hard) { const p = this.world.plane(id); if (!p || p.v < 0.1 || !p.blockedBy) { if (p) p.late = false; this.hard.delete(id); } } }
  private find(): void {
    const w = this.world;
    const on = w.planes.filter((p) => (p.phase === 'taxiIn' || p.phase === 'taxiOut') && p.v > 1.5 && p.drive && !p.holdPosition && !p.drive.brakeFor && p.routed && !this.of(p.id) && w.crossingLine(p) === null && !w.onRunway(p));
    const ways = new Map<string, Ahead>(), way = (p: Plane): Ahead => { const l = ways.get(p.id) ?? ahead(p); ways.set(p.id, l); return l; };
    on.forEach((a, i) => { for (const b of on.slice(i + 1)) {
      if (Math.hypot(a.x - b.x, a.z - b.z) > 560 || this.of(a.id) || this.of(b.id)) continue;
      if (!waitsFor(a, b) || !waitsFor(b, a)) continue; // for a third
      const f = forecast(way(a), way(b)); if (!f || f.t < SOON || f.t > FAR || behind(way(a), b) || behind(way(b), a)) continue;
      if ([a, b].some((p, k) => f.s[k]! - p.drive!.s < ROOM || Math.min(p.drive!.path.length, p.drive!.stopAt) - f.s[k]! < END) || headOn(claimOf(a), claimOf(b))) continue;
      this.all = [...this.all, { pair: [a.id, b.id], ways: [a.drive!, b.drive!], at: w.time + f.t, s: f.s, giving: null, since: w.time }];
    } });
  }
}

/** If it waits for anybody, may it be this one? 'traffic' is whoever would be left without a way on. */
const waitsFor = (p: Plane, q: Plane): boolean => p.blockedBy === null || p.blockedBy === q.id || p.blockedBy === 'traffic';
/** Is this plane on its way along the line on which the other already rolls ahead of it? */
const behind = (way: Ahead, q: Plane): boolean => way.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 14 && Math.cos(p.h - q.h) > 0.8);
type Ahead = readonly (Plane & { s: number })[];
/** When and where two planes touch, or all but touch, if both taxi on. */
function forecast(a: Ahead, b: Ahead): { t: number; s: [number, number] } | null {
  for (let i = 0; i < a.length; i++) for (let k = 0; k <= SLACK; k++) for (const [p, q] of k ? [[a[i], b[i + k]], [a[i + k], b[i]]] : [[a[i], b[i]]]) if (p && q && touching(p, q)) return { t: i * LOOK, s: [p.s, q.s] };
  return null;
}
/** Where a plane will be, every so often, when nothing stops it. */
function ahead(p: Plane): Ahead {
  const d = p.drive!, out: (Plane & { s: number })[] = []; let { s } = d, { v } = p;
  for (let t = 0; t <= FAR + 4; t += LOOK) {
    const at = d.path.at(s); out.push({ ...p, x: at.x, z: at.z, h: t ? at.h : p.h, s });
    v = Math.min(v + 0.6 * LOOK, d.limits[d.path.indexAt(s)]!, Math.sqrt(1.7 * Math.max(0, d.stopAt - s))); s = Math.min(s + v * LOOK, d.stopAt, d.path.length);
  }
  return out;
}
