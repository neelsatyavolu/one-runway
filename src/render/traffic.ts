// Cars keep their distance from the one ahead, give way where they join another road, and drive on along the next.
// Each makes a trip of a few kilometres. When it is over, or the map is, the car goes on somewhere else, out of view: so the roads stay
// as full as they were, however long the game runs, and no loop road fills up with cars that cannot find the way out.
import { type Driver, type Fork, type Lane, go, place } from './lanes.ts';

const EXIT = 0.3, GAP = 2.6, HEADWAY = 1.1, LOOK = 45, PATIENCE = 5, STUCK = 14, STEP = 0.2, MOST = 1.2, TRIP = [800, 3000] as const;
type Seen = (x: number, y: number, z: number) => boolean;

const forksOf = (l: Lane): Fork[] => [...l.ends, ...l.exits];
/** How far it still is to the nearest way off the map for a car that takes each fork; forks without one are left out. */
function waysOut(lanes: readonly Lane[]): Map<Fork, number> {
  const all = lanes.flatMap(forksOf), onward = new Map(all.map((f) => [f, forksOf(f.to).filter((g) => g.at > f.s + 5)])), out = new Map<Fork, number>();
  for (let more = true; more; ) {
    more = false;
    for (const f of all) { const d = f.to.ends.length ? Math.min(...onward.get(f)!.map((g) => g.at - f.s + (out.get(g) ?? Infinity))) : f.to.length - f.s; if (d < (out.get(f) ?? Infinity) - 0.1) { out.set(f, d); more = true; } }
  }
  return out;
}

export class Traffic {
  private readonly lanes: readonly Lane[]; private readonly out: ReadonlyMap<Fork, number>; private readonly upTo: number[] = []; private readonly done: Driver[] = []; private away: Driver[] = []; private seed = 77;
  constructor(lanes: readonly Lane[]) { this.lanes = lanes; this.out = waysOut(lanes); let sum = 0; for (const l of lanes) this.upTo.push((sum += l.length)); }
  private readonly chance = (): number => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
  add(lane: Lane, s: number, long: number): Driver {
    const c: Driver = { lane, s, v: 0, i: 0, from: null, run: 0, next: null, pace: 0.92 + this.chance() * 0.16, long, waited: 0, trip: 0, away: false }; this.start(c, lane, s); return c;
  }
  private start(c: Driver, lane: Lane, s: number): void { c.lane = lane; c.s = s; c.i = place(lane, s); c.v = lane.v * c.pace; c.from = null; c.waited = 0; c.trip = TRIP[0] + this.chance() * (TRIP[1] - TRIP[0]); c.away = false; this.enter(c); }
  /** Puts it among the cars on its lane, in its place, and decides where it will leave that. */
  private enter(c: Driver): void {
    const q = c.lane.on; let k = q.length; while (k > 0 && q[k - 1]!.s < c.s) k--; q.splice(k, 0, c);
    const ways = forksOf(c.lane).filter((f) => f.at > c.s + 5), known = ways.filter((f) => this.out.has(f)), good = known.length ? known : ways, ends = good.filter((f) => f.at >= c.lane.length); c.next = ends.length ? ends[Math.floor(this.chance() * ends.length)]! : null;
    if (c.trip < 0 && c.lane.ends.length) { const far = (f: Fork): number => f.at + (this.out.get(f) ?? Infinity); for (const f of good) if (!c.next || far(f) < far(c.next)) c.next = f; } // it has been about long enough: the shortest way out
    else for (const f of good) if (f.at < c.lane.length && this.chance() < EXIT) { c.next = f; break; }
  }
  private free(lane: Lane, s: number, long: number, spare: number): boolean { for (const o of lane.on) if (Math.abs(o.s - s) < (o.long + long) / 2 + spare) return false; return true; }
  /** Room ahead of it on the road it is about to join: up to the last car there, or to the junction when somebody comes along who goes first. */
  private room(c: Driver, f: Fork): number {
    const left = f.at - c.s; let best = Infinity;
    for (const o of f.to.on) { // foremost first
      if (o === c || o.s > f.s + LOOK) continue; if (o.s >= f.s) { best = left + o.s - f.s - o.long / 2; continue; }
      if (c.waited < PATIENCE && f.s > 1 && left < 25 && f.s - o.s < o.v * 1.6 + o.long) best = Math.min(best, left); break;
    }
    return best;
  }
  /** `seen` tells which places are in view. */
  step(dt: number, seen: Seen): void { for (let t = Math.min(dt, MOST); t > 1e-6; t -= STEP) this.move(Math.min(t, STEP), seen); }
  private move(dt: number, seen: Seen): void {
    const { done } = this; done.length = 0;
    for (const l of this.lanes) for (let k = 0; k < l.on.length; k++) {
      const c = l.on[k]!, ahead = k ? l.on[k - 1]! : null, end = c.next?.at ?? l.length, clear = ahead ? ahead.s - (ahead.long + c.long) / 2 : Infinity; let room = clear - c.s;
      if (c.next && end - c.s < LOOK) room = Math.min(room, this.room(c, c.next) - c.long / 2);
      const wish = Math.min(l.v * c.pace, Math.max(0, (room - GAP) / HEADWAY)), was = c.s; c.v = Math.max(0, c.v + Math.max((room < GAP ? -14 : -6) * dt, Math.min(2 * dt, wish - c.v)));
      c.s = Math.max(was, Math.min(c.s + c.v * dt, clear - 0.3)); if (c.s - was < c.v * dt * 0.5) c.v = (c.s - was) / dt; // never into the one ahead
      if (c.v < 0.5) c.waited += dt; else if (c.v > 3) c.waited = 0; c.trip -= c.s - was; if (c.from && (c.run += c.s - was) >= 45) c.from = null;
      if (c.s >= end || c.trip < 0 || c.waited > STUCK) done.push(c); else while (c.i < l.ss.length - 2 && l.ss[c.i + 1]! < c.s) c.i++;
    }
    for (const c of done) this.pass(c, seen);
    this.away = this.away.filter((c) => !this.back(c, seen));
  }
  /** At the end of its lane, or of its trip. */
  private pass(c: Driver, seen: Seen): void {
    const l = c.lane, f = c.next, end = f?.at ?? l.length, over = c.s - end; c.i = place(l, c.s);
    const leaves = (over >= 0 && !f) || ((c.trip < 0 || c.waited > STUCK) && !seen(l.xs[c.i]!, l.ys[c.i]!, l.zs[c.i]!));
    if (!leaves && over < 0) return;
    if (!leaves && f && c.waited <= STUCK && !this.free(f.to, f.s + over, c.long, 0)) { c.s = end - 0.01; c.v = 0; c.i = place(l, c.s); return; } // two came at once: this one waits
    l.on.splice(l.on.indexOf(c), 1); if (leaves) { c.away = true; this.away.push(c); return; }
    c.s = end; c.i = place(l, end); go(c, f!, over); c.waited = 0; this.enter(c);
  }
  /** Looks for a free stretch of road out of view: any metre is as likely as any other. */
  private back(c: Driver, seen: Seen): boolean {
    for (let k = 0; k < 4; k++) {
      const at = this.chance() * this.upTo.at(-1)!; let a = 0, b = this.lanes.length - 1; while (a < b) { const m = (a + b) >> 1; if (this.upTo[m]! < at) a = m + 1; else b = m; }
      const l = this.lanes[a]!, s = Math.max(0, l.length - (this.upTo[a]! - at)), i = place(l, s); if (seen(l.xs[i]!, l.ys[i]!, l.zs[i]!) || !this.free(l, s, c.long, 14)) continue;
      this.start(c, l, s); return true;
    }
    return false;
  }
}
