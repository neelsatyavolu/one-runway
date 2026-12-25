// Where one road runs into another, the edge line of neither may cross the other's surface.
import type { P3, Road } from './roads.ts';

export const SHOULDER = 0.9;
/** Half a road's surface, shoulder included. */
export const halfOf = (r: Road): number => (r.one ? r.n * 1.75 : r.n * 3.5) + SHOULDER;
const CELL = 16, MOST = 3, END = 1.5;
interface Piece { road: number; a: P3; b: P3; ya: number; yb: number; dx: number; dz: number; long: number; half: number; first: boolean; last: boolean }

/** How far a place on road `self` is outside the lanes of every other road at its height: under nought it is on one of them. Never more than three metres either way. */
export function clearance(lines: readonly (readonly P3[])[], halves: readonly number[], ground: (x: number, z: number) => number): (self: number, x: number, z: number, y: number) => number {
  const cells = new Map<number, Piece[]>(), key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  lines.forEach((l, road) => { const ys = l.map((p) => ground(p[0], p[1]) + p[2]); for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i]!, b = l[i + 1]!, piece: Piece = { road, a, b, ya: ys[i]!, yb: ys[i + 1]!, dx: b[0] - a[0], dz: b[1] - a[1], long: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, half: halves[road]! - SHOULDER, first: i === 0, last: i + 2 === l.length };
    const from = key(a[0], a[1]), to = key(b[0], b[1]); for (const k of from === to ? [from] : [from, to]) { const c = cells.get(k); if (c) c.push(piece); else cells.set(k, [piece]); }
  } });
  return (self, x, z, y) => {
    let least = MOST;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const near = cells.get(key(x + i * CELL, z + j * CELL)); if (near) for (const q of near) {
      if (q.road === self) continue; const { dx, dz, long: L } = q, along = ((x - q.a[0]) * dx + (z - q.a[1]) * dz) / L;
      // where a road only goes on as another, neither lies on the other
      if ((q.first && along < END) || (q.last && along > L - END)) continue;
      const t = Math.min(1, Math.max(0, along / L)), d = Math.sqrt((x - q.a[0] - dx * t) ** 2 + (z - q.a[1] - dz * t) ** 2) - q.half;
      if (d < least && Math.abs(q.ya + (q.yb - q.ya) * t - y) < 0.7) least = d;
    } }
    return Math.max(-MOST, least);
  };
}
