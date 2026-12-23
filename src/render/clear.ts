// Where things may stand: off the pavement planes use, and out of reach of a wing on any taxi line or gate.
import airfield from '../../data/ksan/airfield.json' with { type: 'json' };
import { type P2, pointToSegment } from '../sim/geom.ts';
import { EDGES, NODES, STANDS } from '../sim/network.ts';

const PIECES = airfield.pavement as unknown as P2[][];
export const paved = (x: number, z: number): boolean => PIECES.some((q) => { let odd = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i]!, b = q[j]!; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; } return odd; });
const past = (p: P2, a: P2, b: P2, r: number): boolean => pointToSegment(p, a, b) > r;
/** No wing passes within `room` metres. At a gate the wings begin about 12 m behind the nose. */
export const clearOfWings = (x: number, z: number, room = 4): boolean =>
  EDGES.every((e) => e.points.every((p, i) => i === 0 || past([x, z], e.points[i - 1]!, p, Math.min(e.span, 52) / 2 + room)))
  && Object.values(STANDS).every((s) => { const nose = s.stop, wing: P2 = [nose[0] - 12 * Math.cos(s.heading), nose[1] - 12 * Math.sin(s.heading)]; return past([x, z], nose, wing, 5 + room) && past([x, z], wing, NODES[s.node]!, s.span / 2 + room - 1); });
