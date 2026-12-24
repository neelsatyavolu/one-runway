// node --experimental-strip-types tools/lines.ts <cache dir>: the painted lines, with their corners rounded, for build_scene.py
import { writeFileSync } from 'node:fs';
import { Path, type P2 } from '../src/sim/geom.ts';
import { CONNECTORS, EDGES, direction, lineOf, offLine, onLine, NODES, STANDS, edgesAt, other, pointsFrom, leaving, reaching } from '../src/sim/network.ts';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const walk = (pts: readonly P2[], r = 28): P2[] => { const p = new Path(pts, r), out: P2[] = []; for (let s = 0; s <= p.length; s += 2) { const q = p.at(s); out.push([q.x, q.z]); } out.push(pts[pts.length - 1]!); return out; };
const taxi: P2[][] = EDGES.map((e) => walk(e.points));
// every turn a plane can take between two taxiways
for (const id of Object.keys(NODES)) { const es = edgesAt(id); for (const a of es) for (const b of es) if (a.index < b.index) {
  const turn = Math.abs(wrap(leaving(b, id) - reaching(a, id)));
  if (turn > 0.05 && turn < 2.2) { const p = [...pointsFrom(a, other(a, id)), ...pointsFrom(b, id).slice(1)]; taxi.push(walk(p)); }
} }
for (const c of Object.values(CONNECTORS)) for (const [end, e] of Object.entries(c.exits)) if (e) { const l = lineOf(end), [s] = onLine(l, ...e.path[0]!); taxi.push(walk([offLine(l, s - direction(end) * 60, 0), ...e.path, c.hold])); }
const stands = Object.values(STANDS).map((s) => { const b: P2 = [s.stop[0] - Math.cos(s.heading) * 48, s.stop[1] - Math.sin(s.heading) * 48]; return walk([NODES[s.node]!, b, s.stop], 20); });
writeFileSync(`${process.argv[2]}/lines.json`, JSON.stringify({ taxi, stands }));
console.log(taxi.length, stands.length);
