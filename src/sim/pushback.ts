// How a plane backs away from its gate: along which lane, how far, and which way it then faces.
import { type DriveOptions, plain } from './drive.ts';
import { type P2, dist, wrap } from './geom.ts';
import { STANDS, edgesAt, leaving, other, pointsFrom, reaching } from './network.ts';
import { type Plane, tailLength } from './plane.ts';
import { type Route, routeBlocks } from './routes.ts';
import type { World } from './world.ts';

export interface PushPlan { options: DriveOptions; way: ReturnType<typeof plain>; blocks: string[]; node: string; heading: number; route: Route }

/** Plans last worked out, and all that they rest on: a plane may ask for minutes before its lane is free. */
const known = new WeakMap<Plane, { on: string; plan: PushPlan | null }>();
/** The cheapest push that leaves the plane pointing along a route to the runway; null when none fits. */
export function pushPlan(world: World, p: Plane): PushPlan | null {
  const on = `${world.flowName} ${world.headwind} ${p.stand} ${p.mass}`, old = known.get(p); if (old?.on === on) return old.plan;
  const plan = work(world, p); known.set(p, { on, plan }); return plan;
}
function work(world: World, p: Plane): PushPlan | null {
  const s = STANDS[p.stand]!, wb = p.type.wheelbase;
  const dir: P2 = [Math.cos(s.heading), Math.sin(s.heading)];
  const start: P2 = [s.stop[0] - dir[0] * wb, s.stop[1] - dir[1] * wb];
  const lead = world.standLead(p).points; // node, (back), stop
  const node = lead[0]!;
  let best: PushPlan | null = null, bestCost = Infinity;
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
    const route = world.departureChoices(p, s.node, heading)[0]?.route;
    if (!route) continue;
    const cost = route.length + turn * 60;
    if (cost >= bestCost) continue;
    // cut the line where the main wheels come to rest
    const cutPts: P2[] = [];
    let left = need;
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) { cutPts.push(pts[0]!); continue; }
      const a = pts[i - 1]!, b = pts[i]!, L = dist(a, b);
      if (L >= left) { cutPts.push([a[0] + ((b[0] - a[0]) * left) / L, a[1] + ((b[1] - a[1]) * left) / L]); break; }
      cutPts.push(b); left -= L;
    }
    const outward = [...lead].reverse().slice(1, -1).filter((q) => dist(q, s.stop) > wb + 2);
    best = { way: plain([start, ...outward, ...cutPts]), options: { reverse: true, radius: 24, brake: 0.2 }, blocks, node: s.node, heading, route };
    bestCost = cost;
  }
  return best;
}
