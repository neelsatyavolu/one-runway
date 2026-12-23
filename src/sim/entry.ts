// What a pilot checks before taxiing onto the runway, and before opening the throttles.
import { bumps, inTheWay } from './contact.ts';
import { RUNWAY } from './network.ts';
import type { Plane } from './plane.ts';

/** Metres past the hold line after which a plane is on its way and the others wait for it. */
const COMMITTED = 1.5;
export const committed = (p: Plane): boolean => p.phase === 'entering' && p.drive!.s > COMMITTED;

/** The plane with a little room round it. */
const wide = (p: Plane): Plane => ({ ...p, type: { ...p.type, span: p.type.span * 1.12, nose: p.type.nose + 3, length: p.type.length + 5 } });
/** Where a plane that is lining up will be on the way to its spot. */
function stages(q: Plane): Plane[] {
  if (q.phase !== 'entering') return [q];
  const d = q.drive!, out = [q]; for (let k = 1; k <= 5; k++) { const at = d.path.at(d.s + ((q.lineupSpot - d.s) * k) / 5); out.push({ ...q, x: at.x, z: at.z, h: at.h }); }
  return out;
}

/** At the hold line: who has to be out of the way before `p` can line up? `before` were told to go first. */
export function holdFor(p: Plane, planes: readonly Plane[], before: readonly Plane[]): string | null {
  const reach = p.lineupSpot - p.drive!.s, body = wide(p);
  for (const q of planes) {
    const counts = q !== p && (q.phase === 'lined' || (q.phase === 'roll' && q.v < 25) || (q.phase === 'crossing' && q.blockedBy !== p.id) || (q.phase === 'entering' && (committed(q) || before.includes(q))));
    if (counts && bumps(body, stages(q), reach)) return q.id;
  }
  return null;
}

/** Seconds until a landed plane is clear of the runway, and where it leaves. */
function leaving(q: Plane): { in: number; x: number } {
  const d = q.drive; if (!d || q.v < 1) return { in: Infinity, x: q.x };
  let u = 0, at = d.path.at(d.s); const out = RUNWAY.width / 2 + q.type.length - q.type.nose + 4;
  while (Math.abs(at.z) < out && d.s + u < d.path.length) { u += 10; at = d.path.at(d.s + u); }
  // fast down the runway, about 8 m/s through the turn
  return { in: Math.max(0, u - 70) / Math.max(8, q.v * 0.6) + Math.min(u, 70) / 8, x: at.x };
}

/** Who is in front of a takeoff and will still be there when it arrives? `way` is +1 or -1 along x. */
export function inFront(p: Plane, planes: readonly Plane[], way: number, onRunway: (q: Plane) => boolean): string | null {
  for (const q of planes) {
    if (q === p) continue;
    if (q.phase === 'roll') { if (inTheWay(p, q, 500)) return q.id; continue; }
    if ((q.x - p.x) * way <= 0 || q.alt > 5) continue;
    if (q.phase === 'rollout') {
      const gone = leaving(q), far = Math.max(0, (gone.x - p.x) * way - 60);
      if (onRunway(q) && gone.in > Math.sqrt((2 * far) / 1.9) + 5) return q.id;
    } else if (q.phase === 'entering' ? committed(q) || q.blockedBy === null : q.phase === 'lined' || q.phase === 'crossing' || q.phase === 'flare' || onRunway(q)) return q.id;
  }
  return null;
}
