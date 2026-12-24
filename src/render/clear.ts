// Where things may stand: off the pavement planes use, and out of reach of a wing on any taxi line or gate.
import { type P2, pointToSegment } from '../sim/geom.ts';
import { EDGES, NODES, STANDS } from '../sim/network.ts';
import { AIRFIELD } from './site.ts';

type Box = readonly [number, number, number, number];
const boxed = (pts: readonly P2[], room = 0): Box => [Math.min(...pts.map((p) => p[0])) - room, Math.min(...pts.map((p) => p[1])) - room, Math.max(...pts.map((p) => p[0])) + room, Math.max(...pts.map((p) => p[1])) + room];
const within = ([x0, z0, x1, z1]: Box, x: number, z: number, more = 0): boolean => x >= x0 - more && x <= x1 + more && z >= z0 - more && z <= z1 + more;
// each piece with the box round it: most points are far from most pieces
const boxes = (rings: readonly P2[][]) => rings.map((q) => ({ q, box: boxed(q) }));
const PIECES = boxes(AIRFIELD.pavement), HOLES = boxes(AIRFIELD.holes ?? []);
const among = (list: typeof PIECES, x: number, z: number): boolean => list.some(({ q, box }) => { if (!within(box, x, z)) return false; let odd = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i]!, b = q[j]!; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; } return odd; });
export const paved = (x: number, z: number): boolean => among(PIECES, x, z) && !among(HOLES, x, z);
/** Lines the middle of a plane runs along, and how far to either side its wings reach. At a gate they begin about 12 m behind the nose. */
const LINES: { a: P2; b: P2; r: number; box: Box }[] = [
  ...EDGES.flatMap((e) => e.points.slice(1).map((b, i) => ({ a: e.points[i]!, b, r: Math.min(e.span, 52) / 2 }))),
  ...Object.values(STANDS).flatMap((s) => { const nose = s.stop, wing: P2 = [nose[0] - 12 * Math.cos(s.heading), nose[1] - 12 * Math.sin(s.heading)]; return [{ a: nose, b: wing, r: 5 }, { a: wing, b: NODES[s.node]!, r: s.span / 2 - 1 }]; }),
].map((l) => ({ ...l, box: boxed([l.a, l.b], l.r) }));
/** No wing passes within `room` metres. */
export const clearOfWings = (x: number, z: number, room = 4): boolean => LINES.every((l) => !within(l.box, x, z, room) || pointToSegment([x, z], l.a, l.b) > l.r + room);
