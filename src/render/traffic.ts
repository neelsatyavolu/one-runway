// Cars keep their distance from the one ahead, give way where they join another road, and drive on along the next.
import { type Driver, type Fork, type Lane, go, place } from './lanes.ts';

const EXIT = 0.3, GAP = 2.6, HEADWAY = 1.1, LOOK = 45, PATIENCE = 5, STUCK = 14;
type Seen = (x: number, y: number, z: number) => boolean;

/** Puts a car among those on its lane, in its place. */
function enter(c: Driver): void { const q = c.lane.on; let k = q.length; while (k > 0 && q[k - 1]!.s < c.s) k--; q.splice(k, 0, c); }

export class Traffic {
  private readonly entries: readonly Lane[]; private readonly leaving: Driver[] = []; private seed = 77;
  private readonly lanes: readonly Lane[];
  constructor(lanes: readonly Lane[]) { this.lanes = lanes; this.entries = lanes.filter((l) => !l.fed); }
  private readonly chance = (): number => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  add(lane: Lane, s: number, long: number): Driver {
    const c: Driver = { lane, s, v: lane.v, i: place(lane, s), from: null, run: 0, next: null, pace: 0.92 + this.chance() * 0.16, long, waited: 0 }; c.next = this.plan(c); enter(c); return c;
  }
  private plan(c: Driver): Fork | null {
    for (const f of c.lane.exits) if (f.at > c.s + 5 && this.chance() < EXIT) return f;
    const { ends } = c.lane; return ends.length ? ends[Math.floor(this.chance() * ends.length)]! : null;
  }
  /** Room ahead of it on the road it is about to join: up to the last car there, or to the junction when somebody comes along who goes first. */
  private room(c: Driver, f: Fork): number {
    const left = f.at - c.s; let best = Infinity;
    for (const o of f.to.on) { // foremost first
      if (o === c || o.s > f.s + LOOK) continue; if (o.s >= f.s) { best = left + o.s - f.s - o.long; continue; }
      if (c.waited < PATIENCE && f.s > 1 && left < 25 && f.s - o.s < o.v * 1.6 + o.long) best = Math.min(best, left + (f.s - o.s < o.long ? -o.long : 0)); break;
    }
    return best;
  }
  /** `seen` tells which places are in view: a car that leaves the map comes back in where it cannot be seen, if it can. */
  step(dt: number, seen: Seen): void {
    if (!(dt > 0)) return; const { leaving } = this; leaving.length = 0;
    for (const l of this.lanes) for (let k = 0; k < l.on.length; k++) {
      const c = l.on[k]!, ahead = k ? l.on[k - 1]! : null, end = c.next?.at ?? l.length; let room = ahead ? ahead.s - c.s - (ahead.long + c.long) / 2 : Infinity;
      if (c.next && end - c.s < LOOK) room = Math.min(room, this.room(c, c.next) - c.long / 2);
      if (c.waited > STUCK) room = Infinity; // whatever it is, it must not last for ever
      const wish = Math.min(l.v * c.pace, Math.max(0, (room - GAP) / HEADWAY)); c.v = Math.max(0, c.v + Math.max((room < GAP ? -14 : -6) * dt, Math.min(2 * dt, wish - c.v))); if (c.v < 0.5) c.waited += dt; else if (c.v > 3) c.waited = 0;
      c.s += c.v * dt; if (c.from && (c.run += c.v * dt) >= 45) c.from = null;
      if (c.s >= end) leaving.push(c); else while (c.i < l.ss.length - 2 && l.ss[c.i + 1]! < c.s) c.i++;
    }
    for (const c of leaving) {
      const q = c.lane.on, f = c.next, over = c.s - (f?.at ?? c.lane.length); q.splice(q.indexOf(c), 1);
      if (f) { c.s = f.at; c.i = place(c.lane, c.s); go(c, f, over); }
      else { if (this.entries.length) for (let k = 0; k < 8; k++) { c.lane = this.entries[Math.floor(this.chance() * this.entries.length)]!; if (!seen(c.lane.xs[0]!, c.lane.ys[0]!, c.lane.zs[0]!) && (c.lane.on.at(-1)?.s ?? 99) > 15) break; } c.s = 0; c.i = 0; c.v = c.lane.v; c.from = null; }
      enter(c); c.next = this.plan(c);
    }
  }
}
