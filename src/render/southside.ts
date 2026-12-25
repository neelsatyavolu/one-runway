// Atlanta's two southern runways, which another tower looks after. Ten planes go round and round there: back from a gate, out to
// the departure runway, away, in again on the other one and to the same gate. It is scenery: where each of them is follows from the
// clock alone, so nothing has to be kept or saved, and the simulation knows nothing of it. tools/build_south.py draws their ways.
import ways from '../../data/katl/south.json' with { type: 'json' };
import type { Plane, Phase } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';

interface Way { gate: string; push: number[]; out: number[]; in: number[] }
type Flow = 'west' | 'east';
/** Seconds between two take-offs, and for one plane to be back where it was. */
const EVERY = 150; export const ROUND = EVERY * 10;
/** In which order they leave, and how long after its own take-off each of them touches down: found by trying, so that none meets another (tests/southside.test.ts). */
export const PLAN = { order: [2, 7, 4, 9, 5, 0, 3, 8, 1, 6], back: 460 };
const HOOK = 35, LINED = 12, GONE = 170, FINAL = 200; // seconds
const TAXI = 9, PUSH = 1.5, SIDEWAYS = 0.65, GAIN = 0.35, BRAKE = 0.45, LANDING = 70, LEAVING = 22, ROTATE = 72, THRUST = 2.2, SLOPE = 0.0524;
const RUNWAY = { west: { dir: -1, touch: 1500 }, east: { dir: 1, touch: -420 } } as const, ARRIVALS = 1964.5;

/** A way over the ground, with the time at which each point of it is passed. */
export class Track {
  readonly long: number; readonly takes: number;
  private readonly xs: number[] = []; private readonly zs: number[] = []; private readonly ss: number[] = []; private readonly ts: number[] = [0]; private readonly vs: number[] = [];
  constructor(flat: readonly number[], from: number, to: number, top = TAXI) {
    const STEP = 4; let s = 0;
    for (let i = 0; i + 3 < flat.length; i += 2) {
      const [ax, az, bx, bz] = flat.slice(i, i + 4) as [number, number, number, number], d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(d / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) { this.xs.push(ax + ((bx - ax) * k) / n); this.zs.push(az + ((bz - az) * k) / n); this.ss.push(s + (d * k) / n); }
      s += d;
    }
    this.long = s; const n = this.xs.length, { xs, zs, ss, vs, ts } = this;
    for (let i = 0; i < n; i++) { // slower where it bends
      const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), turn = Math.abs(bend(Math.atan2(zs[b]! - zs[i]!, xs[b]! - xs[i]!) - Math.atan2(zs[i]! - zs[a]!, xs[i]! - xs[a]!))), R = i > a && b > i ? (ss[b]! - ss[a]!) / 2 / Math.max(turn, 1e-4) : 1e4;
      vs.push(Math.min(Math.max(top, from), Math.max(2.4, Math.sqrt(SIDEWAYS * R))));
    }
    vs[0] = from; vs[n - 1] = to; if (from > top) for (let i = 1; i < n; i++) vs[i] = Math.max(top, Math.sqrt(Math.max(0, from * from - 2 * 0.9 * ss[i]!))) > top ? Math.sqrt(from * from - 2 * 0.9 * ss[i]!) : Math.min(vs[i]!, top); // off the runway fast
    for (let i = 1; i < n; i++) vs[i] = Math.min(vs[i]!, Math.sqrt(vs[i - 1]! ** 2 + 2 * GAIN * (ss[i]! - ss[i - 1]!)));
    for (let i = n - 2; i >= 0; i--) vs[i] = Math.min(vs[i]!, Math.sqrt(vs[i + 1]! ** 2 + 2 * (from > top ? 0.9 : BRAKE) * (ss[i + 1]! - ss[i]!)));
    for (let i = 1; i < n; i++) ts.push(ts[i - 1]! + (2 * (ss[i]! - ss[i - 1]!)) / Math.max(0.2, vs[i]! + vs[i - 1]!));
    this.takes = ts[n - 1]!;
  }
  /** How far along it is after `t` seconds, and how fast. */
  gone(t: number): { s: number; v: number } {
    const { ts, ss, vs } = this, i = last(ts, t), d = ts[i + 1]! - ts[i]!, u = Math.max(0, Math.min(1, (t - ts[i]!) / d)), v0 = vs[i]!, v1 = vs[i + 1]!;
    return { s: ss[i]! + (ss[i + 1]! - ss[i]!) * (v0 + v1 > 0.01 ? (u * (2 * v0 + (v1 - v0) * u)) / (v0 + v1) : u), v: t <= 0 || t >= this.takes ? 0 : v0 + (v1 - v0) * u };
  }
  /** The point at `s` metres; before the beginning and past the end it goes straight on. */
  at(s: number): [number, number] { const { ss, xs, zs } = this, i = last(ss, s), k = (s - ss[i]!) / (ss[i + 1]! - ss[i]! || 1); return [xs[i]! + (xs[i + 1]! - xs[i]!) * k, zs[i]! + (zs[i + 1]! - zs[i]!) * k]; }
}
const bend = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The last of these that is not past `v`, but never the very last. */
function last(all: readonly number[], v: number): number { let a = 0, b = all.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (all[m]! <= v) a = m; else b = m - 1; } return a; }

interface Trip { push: Track; out: Track; in: Track; from: number; rollout: number; brake: number; lined: [number, number] }
function trip(w: Way, flow: Flow): Trip {
  const { dir, touch } = RUNWAY[flow], n = w.out.length, lined: [number, number] = [w.out[n - 2]! + dir * 40, w.out[n - 1]!], away = Math.abs(w.in[0]! - touch), brake = (LANDING ** 2 - LEAVING ** 2) / 2 / away;
  const push = new Track(w.push, 0, 0, PUSH), out = new Track([...w.out, ...lined], 0, 0);
  return { push, out, in: new Track(w.in, LEAVING, 0), from: -(LINED + out.takes + HOOK + push.takes), rollout: (LANDING - LEAVING) / brake, brake, lined };
}
type Pose = Pick<Plane, 'x' | 'z' | 'alt' | 'h' | 'pitch' | 'steer' | 'v' | 'phase' | 'gear' | 'power' | 'reverse' | 'since'>;
const FAR = -4e5;
/** Where a plane is `t` seconds after its take-off run began. `base`: metres between its nose wheel and its main wheels. */
function pose(q: Trip, flow: Flow, t: number, base: number): Pose | null {
  const { dir, touch } = RUNWAY[flow], h = dir < 0 ? Math.PI : 0, on = (phase: Phase, since: number, p: Partial<Pose>): Pose => ({ x: 0, z: 0, alt: 0, h, pitch: 0, steer: 0, v: 0, gear: 1, power: 0.05, reverse: 0, ...p, phase, since });
  const along = (k: Track, at: number, back: number): Partial<Pose> => { const { s, v } = k.gone(at), a = k.at(s), b = k.at(s + back), to = k.at(s + 3 * Math.sign(-back)), way = Math.atan2(a[1] - b[1], a[0] - b[0]); return { x: a[0], z: a[1], h: way, v, steer: Math.max(-1.1, Math.min(1.1, bend(Math.atan2(to[1] - a[1], to[0] - a[0]) - way))) }; };
  if (t < q.from) return null;
  const pushed = q.from + q.push.takes, off = pushed + HOOK;
  if (t < off) return on(t < pushed ? 'push' : 'ready', t < pushed ? q.from : pushed, { ...along(q.push, t - q.from, base), power: 0 });
  if (t < off + q.out.takes) return on('taxiOut', off, { ...along(q.out, t - off, -base), power: 0.15 });
  if (t < 0) return on('lined', off + q.out.takes, { x: q.lined[0], z: q.lined[1] });
  const air = ROTATE / THRUST, run = (ROTATE * air) / 2;
  if (t < GONE) {
    if (t < air) return on('roll', 0, { x: q.lined[0] + (dir * THRUST * t * t) / 2, z: q.lined[1], v: THRUST * t, power: 1, pitch: 0.16 * Math.max(0, (t - air + 3) / 3) ** 2 });
    const u = t - air, up = u < 8 ? (u * u * 12) / 16 : 48 + (u - 8) * 12; return on('climb', air, { x: q.lined[0] + dir * (run + (ROTATE + Math.min(u, 20) * 0.35) * u), z: q.lined[1], v: ROTATE + Math.min(u, 20) * 0.7, alt: up, power: 0.9, pitch: 0.16 + 0.06 * Math.min(1, u / 6), gear: Math.max(0, Math.min(1, 1 - (u - 4) / 8)) });
  }
  const land = t - PLAN.back; if (land < -FINAL) return on('climb', GONE, { x: FAR, alt: 900 });
  if (land < 0) { // the last seconds flatten out just above the ground
    const d = -land * LANDING, high = d * Math.tan(SLOPE), soft = Math.max(0, 1 - high / 16); return on(high < 14 ? 'flare' : 'final', PLAN.back - FINAL, { x: touch - dir * d, z: ARRIVALS, alt: Math.max(0.05, high * (1 - 0.45 * soft)), v: LANDING, power: 0.35, pitch: 0.045 + 0.04 * soft });
  }
  if (land < q.rollout) return on('rollout', PLAN.back, { x: touch + dir * (LANDING * land - (q.brake * land * land) / 2), z: ARRIVALS, v: LANDING - q.brake * land, pitch: 0.085 * Math.max(0, 1 - land / 4), reverse: Math.max(0, Math.min(1, land / 2, (q.rollout - land) / 3)), power: 0.4 });
  const home = land - q.rollout; if (home < q.in.takes) return on('taxiIn', PLAN.back + q.rollout, along(q.in, home, -base));
  return null;
}
export class Southside {
  private readonly trips = (['west', 'east'] as const).map((f) => (ways[f] as Way[]).map((w) => trip(w, f))); readonly planes: readonly Plane[]; private readonly gates: readonly (readonly [number, number, number])[];
  private flow: Flow | null = null; private readonly waits: boolean[]; private last = 0;
  /** Their ways over the taxiways, as points one after another: x, z, x, z. */
  readonly ways: readonly number[][] = [...ways.west, ...ways.east].flatMap((w) => [w.out, w.in]);
  static readonly gates: readonly string[] = ways.west.map((w) => w.gate);
  /** The planes that stand at `Southside.gates`, in the same order. */
  constructor(planes: readonly Plane[]) { this.planes = planes; this.gates = planes.map((p) => [p.x, p.z, p.h]); this.waits = planes.map(() => false); }
  /** Another shift, or another moment of it: they are where they belong at that time, and none has a round to finish. */
  begin(): void { this.flow = null; this.waits.fill(false); }
  update(world: Pick<World, 'time' | 'flow'>): void {
    if (world.time < this.last || world.time > this.last + 30) this.begin(); this.last = world.time;
    const now: Flow = world.flow.depart[0]!.startsWith('08') ? 'east' : 'west'; this.flow ??= now;
    const at = (i: number): Pose | null => {
      const p = this.planes[i]!, q = this.trips[this.flow === 'west' ? 0 : 1]![i]!, t = (((world.time - PLAN.order[i]! * EVERY) % ROUND) + ROUND) % ROUND;
      for (const u of [t, t - ROUND]) { const o = pose(q, this.flow!, u, p.type.wheelbase); if (o) return { ...o, since: world.time - u + o.since }; } return null;
    };
    let all = this.planes.map((_, i) => at(i));
    // the wind has turned: whoever is under way finishes his round, the others stay at the gate, and then they start the other way
    if (now !== this.flow) { all.forEach((q, i) => { if (!q) this.waits[i] = true; }); if (this.waits.every(Boolean)) { this.flow = now; all = this.planes.map((_, i) => at(i)); } }
    this.planes.forEach((p, i) => {
      const q = all[i]!, [x, z, h] = this.gates[i]!; if (!q && now === this.flow) this.waits[i] = false;
      if (q && !this.waits[i]) { Object.assign(p, q, { due: 1e9 }); return; }
      if (p.phase !== 'parked' && p.phase !== 'gate') Object.assign(p, { x, z, h, alt: 0, pitch: 0, steer: 0, v: 0, phase: 'parked', since: world.time, gear: 1, power: 0, reverse: 0 });
      // a minute before he goes, the crew gets ready as at any other gate
      const left = this.trips[now === 'west' ? 0 : 1]![i]!.from + ROUND - ((((world.time - PLAN.order[i]! * EVERY) % ROUND) + ROUND) % ROUND), soon = !this.waits[i] && now === this.flow && left > 0 && left < 60;
      if (soon) Object.assign(p, { phase: 'gate', due: world.time + left }); else if (p.phase === 'gate') Object.assign(p, { phase: 'parked', due: 1e9 });
    });
  }
  /** The fastest of those in view, in metres a second at one metre from the camera. */
  brisk(sees: (p: Plane) => number): number { let most = 0; for (const p of this.planes) if (p.v > 0.3) most = Math.max(most, p.v * sees(p)); return most; }
}
