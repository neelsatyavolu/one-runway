// Moving a plane along the ground: speed limits from the turns, braking for whatever is ahead,
// reserving blocks, and the main wheels cutting corners behind the nose wheel.
import type { Blocks, Claim } from './blocks.ts';
import { Path, type P2, clamp, wrap } from './geom.ts';
import { LAG, halt, pull, stopping } from './inertia.ts';
import type { Drive, Plane } from './plane.ts';
import { tailLength } from './plane.ts';
import { type BlockSpan, type Route, routeBlocks, routePoints } from './routes.ts';
import { EDGES } from './network.ts';

export const TAXI_SPEED = 11; // m/s, about 21 knots
const TURN_G = 1.05; // sideways, m/s2
const BRAKE = 0.95;
const ACCEL = 0.62;
const PUSH_SPEED = 1.7;
/** A crew told to expedite: about 29 knots on the straight, quicker round the turns, and firmer on the brakes. Not over the last metres to the gate. */
const BRISK = { speed: 15, turn: 1.6, brake: 1.35 }, CALMLY = 130;
/** A tug swings the nose no faster than this, in radians a second. */
const SWING = 0.072;
/** Metres either side over which the heading is evened out while pushed back. */
const EVEN = 14, FINE = 0.5;
/** How far the nose wheel can turn in one metre, in radians. */
const STEERING = 0.12;
/** How quickly the body may start to swing, rad/s2: a short jet at speed would whip round on the same wheel. */
const WHIP = 0.25;
/** How fast the engines and the brakes take hold, m/s3: taxiing, and behind a tug. */
const TAKES = 1.1, TUG_TAKES = 0.16;
/** Kept between a stopped nose and the end of the ground it holds. */
const MARGIN = 9;

export interface Way {
  points: readonly P2[];
  /** Where the blocks begin along `points`. */
  spans: readonly BlockSpan[];
  nodes: readonly { id: string; u: number }[];
  route: Route | null;
}

/** Ways joined end to end. */
export function join(...ways: Way[]): Way {
  const points: P2[] = [], spans: BlockSpan[] = [], nodes: { id: string; u: number }[] = [];
  let at = 0;
  for (const w of ways) {
    const first = w.points[0]!, last = points[points.length - 1];
    if (last) {
      const gap = Math.hypot(first[0] - last[0], first[1] - last[1]);
      if (gap > 0.05) { points.push(first); at += gap; }
    } else points.push(first);
    for (const b of w.spans) {
      const prev = spans[spans.length - 1];
      if (prev && prev.id === b.id) prev.to = at + b.to;
      else spans.push({ id: b.id, from: at + b.from, to: at + b.to });
    }
    nodes.push(...w.nodes.map((n) => ({ id: n.id, u: at + n.u })));
    for (let i = 1; i < w.points.length; i++) {
      const p = w.points[i]!, q = w.points[i - 1]!;
      points.push(p); at += Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
  }
  return { points, spans, nodes, route: [...ways].reverse().find((w) => w.route)?.route ?? null };
}
export const plain = (points: readonly P2[]): Way => ({ points, spans: [], nodes: [], route: null });
export function along(route: Route): Way {
  let u = 0;
  const nodes = [{ id: route.nodes[0]!, u: 0 }];
  route.legs.forEach((l, i) => { u += EDGES[l.edge]!.length; nodes.push({ id: route.nodes[i + 1]!, u }); });
  return { points: routePoints(route), spans: routeBlocks(route), nodes, route };
}

export interface DriveOptions {
  radius?: number;
  reverse?: boolean;
  /** Extra limits: from path-original distance u0 to u1 no faster than v (or free of the taxi limit). */
  zones?: readonly { from: number; to: number; speed: number }[];
  brake?: number;
}

/** Which way the tail points at `s` on the way back: the line's own heading, evened out so the nose swings gently. */
function tailAt(path: Path, s: number): number {
  const h = path.at(s).h, wide = Math.min(1, s / EVEN); let bend = 0, all = 0; // it begins exactly as it stands
  for (let k = -EVEN; k <= EVEN; k += FINE) { const much = EVEN + FINE - Math.abs(k); bend += wrap(path.at(clamp(s + k * wide, 0, path.length)).h - h) * much; all += much; }
  return wrap(h + bend / all);
}

export function makeDrive(way: Way, { radius = 30, reverse = false, zones = [], brake = BRAKE }: DriveOptions = {}): Drive {
  const path = new Path(way.points, radius);
  const n = path.xs.length, limits = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const zone = zones.find((z) => path.us[i]! >= z.from && path.us[i]! <= z.to);
    // look a little either side, so one sharp sample cannot make a plane twitch
    const s = path.ss[i]!, bend = reverse ? Math.abs(wrap(tailAt(path, Math.min(s + 1, path.length)) - tailAt(path, Math.max(s - 1, 0)))) / 2
      : (path.bend[Math.max(0, i - 1)]! + path.bend[i]! * 2 + path.bend[Math.min(n - 1, i + 1)]!) / 4;
    const turning = Math.sqrt(TURN_G / Math.max(bend, 1e-5));
    limits[i] = zone ? zone.speed : reverse ? clamp(SWING / Math.max(bend, 1e-5), 0.25, PUSH_SPEED) : Math.min(TAXI_SPEED, Math.max(2.2, turning));
  }
  for (let i = n - 2; i >= 0; i--) {
    const d = path.ss[i + 1]! - path.ss[i]!;
    limits[i] = Math.min(limits[i]!, Math.sqrt(limits[i + 1]! ** 2 + 2 * brake * d));
  }
  return {
    path, s: 0, reverse, limits, brake, route: way.route,
    spans: way.spans.map((b) => ({ id: b.id, from: path.sOf(b.from), to: path.sOf(b.to) })),
    nodes: way.nodes.map((m) => ({ id: m.id, s: path.sOf(m.u) })),
    brakeFor: null,
    clearTo: way.spans.length ? path.sOf(way.spans[0]!.from) : path.length,
    stopAt: path.length,
  };
}

/** From here on this drive is taken at the pace of a crew that expedites. */
export function hasten(d: Drive): void {
  if (d.reverse || d.brake >= BRISK.brake) return;
  const { path } = d, n = path.xs.length, quick = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const bend = (path.bend[Math.max(0, i - 1)]! + path.bend[i]! * 2 + path.bend[Math.min(n - 1, i + 1)]!) / 4;
    quick[i] = path.ss[i]! > path.length - CALMLY ? d.limits[i]! : Math.min(BRISK.speed, Math.sqrt(BRISK.turn / Math.max(bend, 1e-5)));
  }
  for (let i = n - 2; i >= 0; i--) quick[i] = Math.min(quick[i]!, Math.sqrt(quick[i + 1]! ** 2 + 2 * BRISK.brake * (path.ss[i + 1]! - path.ss[i]!)));
  for (let i = 0; i < n; i++) d.limits[i] = Math.max(d.limits[i]!, quick[i]!);
  d.brake = BRISK.brake;
}

/** How far the plane reaches ahead of and behind its reference wheel, along the path. */
const reach = (p: Plane): [number, number] => p.drive!.reverse
  ? [tailLength(p) - p.type.wheelbase, p.type.wheelbase + p.type.nose]
  : [p.type.nose, tailLength(p)];

/** Blocks from where the plane stands to the end of its way. */
export function claimOf(p: Plane): Claim {
  const d = p.drive;
  if (!d) return { id: p.id, held: p.held, ahead: [] };
  const back = d.s - reach(p)[1];
  return { id: p.id, held: p.held, ahead: d.spans.filter((b) => b.to > back && !p.held.has(b.id)).map((b) => b.id) };
}

/** Everyone who has to move before this way is free for `id`: those standing on it, whoever they wait for, and so on. */
export function inTheWayOf(world: { blocks: Blocks; plane(id: string): Plane | undefined }, id: string, way: readonly string[]): Set<string> {
  const found = new Set<string>();
  const look = (who: string, ahead: readonly string[]): void => {
    for (const b of ahead) {
      const by = world.blocks.blocker(b, who), q = by && by !== id && !found.has(by) ? world.plane(by) : undefined;
      if (q) { found.add(q.id); look(q.id, claimOf(q).ahead); }
    }
  };
  look(id, way); return found;
}

export interface Rules {
  blocks: Blocks;
  claims(): readonly Claim[];
  /** Blocks kept free for a plane leaving the runway. */
  kept(block: string, id: string): string | undefined;
}

/** Reserve the ground needed to keep moving. */
export function reserve(p: Plane, rules: Rules): void {
  const d = p.drive!;
  const [front, rear] = reach(p);
  for (const b of d.spans) {
    if (b.to < d.s - rear && p.held.has(b.id) && !d.spans.some((c) => c !== b && c.id === b.id && c.to >= d.s - rear)) {
      rules.blocks.release(b.id, p.id); p.held.delete(b.id);
    }
  }
  p.blockedBy = null;
  // told to stay where it is: whoever wants to pass in front may
  if (p.holdPosition && p.v < 0.1 && !d.reverse) {
    const under = (id: string) => d.spans.some((c) => c.id === id && c.from <= d.s + front + 1), beyond = d.spans.filter((b) => b.from > d.s + front + 1 && p.held.has(b.id) && !under(b.id));
    for (const b of beyond) if (p.held.delete(b.id)) rules.blocks.release(b.id, p.id);
    if (beyond.length) d.clearTo = Math.min(d.clearTo, beyond[0]!.from);
    return;
  }
  const want = Math.min(d.stopAt + front, d.s + front + (p.v * p.v) / (2 * d.brake) + 45);
  for (const b of d.spans) {
    if (b.to <= d.clearTo + 1e-6) continue;
    if (b.from > want) break;
    if (!p.held.has(b.id)) {
      const by = rules.blocks.blocker(b.id, p.id) ?? rules.kept(b.id, p.id);
      if (by) { p.blockedBy = by; break; }
      if (!rules.blocks.safe(rules.claims(), p.id, [b.id])) { p.blockedBy = 'traffic'; break; }
      rules.blocks.take(b.id, p.id); p.held.add(b.id);
    }
    d.clearTo = b.to;
  }
  if (d.spans.length && d.clearTo >= d.spans[d.spans.length - 1]!.to - 1e-6) d.clearTo = Infinity;
}

/** How hard a crew brakes that has seen the other plane late, m/s². */
export const LATE = 2.3;
/** Room left before the plane must be standing still. */
export function room(p: Plane): number {
  const d = p.drive!;
  const [front] = reach(p);
  return Math.min(d.stopAt - d.s, d.clearTo - MARGIN - front - d.s);
}

const limitAt = (d: Drive, s: number): number => {
  const i = d.path.indexAt(s);
  return Math.min(d.limits[i]!, d.limits[Math.min(i + 1, d.limits.length - 1)]!);
};

/** One step along the ground. `drag`: slowed by at least this much whatever the way ahead allows. */
export function roll(p: Plane, dt: number, options: { accel?: number; brake?: number; drag?: number; quick?: boolean; takes?: number } = {}): void {
  const d = p.drive!, gap = room(p);
  if (p.v === 0 && gap < 0.4) { halt(p); p.brakes = 0; return; }
  const brake = options.brake ?? (p.late ? LATE : d.brake), hard = brake * 1.25, takes = options.takes ?? (d.reverse ? TUG_TAKES : TAKES), before = p.v;
  // the crew looks a moment ahead, so that the brakes have taken hold by the time they are needed
  const on = p.v * LAG, target = Math.min(Math.min(limitAt(d, d.s), limitAt(d, d.s + on)) * (options.quick ? 1.2 : 1), stopping(brake * 0.92, gap - on));
  let want = clamp((target - p.v) / LAG, -hard, options.accel ?? (d.reverse ? 0.13 : ACCEL));
  if ((p.holdPosition || d.brakeFor) && !d.reverse) want = Math.min(want, -Math.min(hard, 0.25 + p.v * 0.9)); // told to stop: brakes on, let go as it comes to rest
  if (options.drag) want = Math.min(want, -options.drag);
  const must = gap > 0.05 ? (p.v * p.v) / (2 * gap) : 0;
  if (must > hard) { p.pull = -must; p.v = Math.max(0, p.v - must * dt); } else pull(p, want, want < 0 ? takes * Math.max(1, brake * 1.6) : takes, dt);
  if (p.v < 0.025 && (gap < 0.12 || want < 0)) halt(p);
  p.brakes = clamp((before - p.v) / dt / 2.5, 0, 1);
  const go = Math.min(p.v * dt, Math.max(0, gap) + 0.02);
  d.s += go; follow(p, go, dt);
}

/** Put the body where the wheels are. */
export function follow(p: Plane, moved: number, dt = 0.05): void {
  const d = p.drive!;
  const q = d.path.at(d.s);
  if (d.reverse) {
    const was = p.h;
    // pushed back: the main wheels follow the line, the nose swings
    p.h = wrap(tailAt(d.path, d.s) + Math.PI);
    p.x = q.x + Math.cos(p.h) * p.type.wheelbase; p.z = q.z + Math.sin(p.h) * p.type.wheelbase;
    // the tug turns the nose wheel to whatever angle swings the nose this fast
    if (moved > 1e-3) p.steer += clamp(clamp(-Math.atan((p.type.wheelbase * wrap(p.h - was)) / moved), -1.1, 1.1) - p.steer, -0.03, 0.03);
    return;
  }
  p.x = q.x; p.z = q.z;
  // the faster it goes, the more gently the wheel is turned
  const off = wrap(q.h - p.h), much = Math.min((STEERING * Math.min(moved, 0.3)) / (1 + (moved / dt / 12) ** 2), (WHIP * dt * dt * p.type.wheelbase) / Math.max(moved, 1e-6));
  p.steer += clamp(clamp(off, -1.2, 1.2) - p.steer, -much, much);
  p.h = wrap(p.h + (Math.sin(p.steer) * moved) / p.type.wheelbase);
}

/** Over the last metres to its gate a plane finishes turning, so that it stops straight on its line: a crew steers a little past the line for that. */
const STRAIGHTEN = 42;
export function square(p: Plane, heading: number, before: number): void {
  const d = p.drive!, left = d.path.length - d.s; if (left >= STRAIGHTEN || d.stopAt < d.path.length - 2) return;
  const share = (Math.max(0, d.s - before) / (left + 2)) * Math.min(1, (STRAIGHTEN - left) / 15); // taken up little by little
  p.h = wrap(p.h + wrap(heading - p.h) * share);
}

/** Put the plane on a new way, keeping any ground it already holds there. */
export function setDrive(p: Plane, d: Drive, blocks: Blocks): void {
  const [, rear] = p.drive === null ? [0, 0] : reach(p);
  void rear;
  p.drive = d;
  const used = new Set(d.spans.map((b) => b.id));
  for (const b of [...p.held]) if (!used.has(b)) { blocks.release(b, p.id); p.held.delete(b); }
  d.clearTo = d.spans.length ? d.spans[0]!.from : Infinity;
  for (const b of d.spans) { if (!p.held.has(b.id)) break; d.clearTo = b.to; }
}
