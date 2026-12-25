// How a plane backs away from its gate: along which lane, how far, and which way it then faces.
import { touching } from './contact.ts';
import { type DriveOptions, follow, plain } from './drive.ts';
import { type P2, Path, dist, wrap } from './geom.ts';
import { STANDS, type Edge, edgesAt, leaving, other, pointsFrom, reaching } from './network.ts';
import { type Drive, type Plane, tailLength } from './plane.ts';
import { type Route, routeBlocks } from './routes.ts';
import type { World } from './world.ts';

type Pose = Pick<Plane, 'x' | 'z' | 'h'>;
/** One way off a gate: along this lane, whatever comes after. */
interface Lane { edge: Edge; options: DriveOptions; way: ReturnType<typeof plain>; blocks: string[]; node: string; heading: number; turn: number }
export interface PushPlan extends Lane { route: Route; cost: number }

/** Plans last worked out, and all that they rest on: a plane may ask for minutes before its lane is free. */
const known = new WeakMap<Plane, { on: string; plans: PushPlan[] }>();
/** Every push that leaves the plane pointing along a route to the runway, the cheapest first. */
export function pushPlans(world: World, p: Plane): PushPlan[] {
  const on = `${world.flowName} ${world.headwind} ${p.stand} ${p.mass}`, old = known.get(p); if (old?.on === on) return old.plans;
  const plans = lanes(p, world.standLead(p).points).flatMap((lane) => {
    const route = world.departureChoices(p, lane.node, lane.heading)[0]?.route; return route ? [{ ...lane, route, cost: route.length + lane.turn * 60 }] : [];
  }).sort((a, b) => a.cost - b.cost);
  known.set(p, { on, plans }); return plans;
}
/** The cheapest push that passes clear of the planes at the gates around; null when none fits. */
export function pushPlan(world: World, p: Plane): PushPlan | null {
  const plans = pushPlans(world, p); if (plans.length < 2) return plans[0] ?? null;
  const near = world.planes.filter((q) => q !== p && (q.phase === 'gate' || q.phase === 'parked') && dist([q.x, q.z], [p.x, p.z]) < 200);
  return plans.find((plan) => { const poses = sweep(p, plan); return !near.some((q) => brushes(p, poses, q)); }) ?? plans[0]!;
}
/** Where the plane is on its way back, every few metres. */
export function sweep(p: Plane, { way, options }: Lane): Pose[] {
  const drive = { path: new Path(way.points, options.radius!), s: 0, reverse: true } as Drive, q: Plane = { ...p, drive }, out: Pose[] = [];
  for (let s = 0; ; s += 3) { drive.s = Math.min(s, drive.path.length); follow(q, 0); out.push({ x: q.x, z: q.z, h: q.h }); if (s >= drive.path.length) return out; }
}
/** The room a wing walker wants on every side, m. */
const ROOM = 2;
/** Would the plane, in any of these places, come too close to one that stands still? */
export function brushes(p: Plane, poses: readonly Pose[], still: Plane): boolean {
  const wide = { ...p, type: { ...p.type, length: p.type.length + ROOM, span: p.type.span + ROOM * 2 } }, reach = p.type.length + still.type.length + 12;
  return poses.some((at) => Math.abs(at.x - still.x) < reach && Math.abs(at.z - still.z) < reach && touching({ ...wide, ...at }, still));
}
/** It first goes this far back the way it stands, m: a gate's line does not always point exactly at the taxi lane. */
const STRAIGHT = 9;
/** The ways off this gate that the taxi lanes give, whether or not they lead to a runway. */
export function lanes(p: Plane, lead: readonly P2[]): Lane[] {
  const s = STANDS[p.stand]!, wb = p.type.wheelbase;
  const dir: P2 = [Math.cos(s.heading), Math.sin(s.heading)];
  const start: P2 = [s.stop[0] - dir[0] * wb, s.stop[1] - dir[1] * wb];
  const node = lead[0]!, out: Lane[] = []; // the lead: node, (back), stop
  for (const e of edgesAt(s.node)) {
    if (e.via.startsWith('H:') || other(e, s.node).startsWith('H:') || e.span < p.type.span) continue;
    const need = 24 + wb + 5, whole = need + tailLength(p) - wb;
    // walk away from the node along the lane, as straight as it goes
    const pts: P2[] = [node];
    const blocks = [`s:${s.id}`, `n:${s.node}`];
    let at = s.node, edge = e, run = 0;
    for (let guard = 0; guard < 12 && run < whole; guard++) {
      const seg = pointsFrom(edge, at);
      pts.push(...seg.slice(1));
      const far = other(edge, at);
      const list = routeBlocks({ legs: [{ edge: edge.index, from: at }], nodes: [], length: 0, via: [], crosses: false });
      for (const b of list) if (run + b.from < whole && !blocks.includes(b.id)) blocks.push(b.id);
      run += edge.length;
      if (run >= whole) break;
      const h = reaching(edge, far);
      const next = edgesAt(far).filter((f) => f !== edge && !other(f, far).startsWith('H:') && f.span >= p.type.span && Math.abs(wrap(leaving(f, far) - h)) < 0.9)
        .sort((a, b) => Math.abs(wrap(leaving(a, far) - h)) - Math.abs(wrap(leaving(b, far) - h)))[0];
      if (!next) break;
      at = far; edge = next;
    }
    if (run < whole) {
      if (whole - run > 44) continue;
      const a = pts[pts.length - 2]!, b = pts[pts.length - 1]!, L = dist(a, b);
      pts.push([b[0] + ((b[0] - a[0]) / L) * 46, b[1] + ((b[1] - a[1]) / L) * 46]);
    }
    const heading = wrap(leaving(e, s.node) + Math.PI);
    const turn = Math.abs(wrap(leaving(e, s.node) - Math.atan2(node[1] - lead[1]![1], node[0] - lead[1]![0])));
    if (turn > 2.3) continue;
    // cut the line where the main wheels come to rest
    const cutPts: P2[] = [];
    let left = need;
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) { cutPts.push(pts[0]!); continue; }
      const a = pts[i - 1]!, b = pts[i]!, L = dist(a, b);
      if (L >= left) { cutPts.push([a[0] + ((b[0] - a[0]) * left) / L, a[1] + ((b[1] - a[1]) * left) / L]); break; }
      cutPts.push(b); left -= L;
    }
    const outward = [...lead].reverse().slice(1, -1).filter((q) => dist(q, s.stop) > wb + STRAIGHT + 2);
    out.push({ edge: e, way: plain([start, [start[0] - dir[0] * STRAIGHT, start[1] - dir[1] * STRAIGHT], ...outward, ...cutPts]), options: { reverse: true, radius: 24, brake: 0.32 }, blocks, node: s.node, heading, turn });
  }
  return out;
}
