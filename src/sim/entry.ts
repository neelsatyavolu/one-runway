// What a pilot checks before taxiing onto the runway, and before opening the throttles.
import { bumps, inTheWay } from './contact.ts';
import { CONNECTORS, direction, lineOf, onLine } from './network.ts';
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

/** Seconds until a landed plane is clear of the runway, and where along it that is. */
function leaving(q: Plane): { in: number; s: number } {
  const l = lineOf(q.rwy), here = () => { const a = d!.path.at(d!.s + u); return onLine(l, a.x, a.z); }; let u = 0;
  const d = q.drive; if (!d || q.v < 1) return { in: Infinity, s: onLine(l, q.x, q.z)[0] };
  let at = here(); const out = l.width / 2 + q.type.length - q.type.nose + 4;
  while (Math.abs(at[1]) < out && d.s + u < d.path.length) { u += 10; at = here(); }
  // fast down the runway, about 8 m/s through the turn
  return { in: Math.max(0, u - 70) / Math.max(8, q.v * 0.6) + Math.min(u, 70) / 8, s: at[0] };
}

/** A landed plane that is rolling off freely, and will be clear within this many seconds: no reason to send the next one round yet. */
export const offInTime = (q: Plane, seconds: number): boolean => q.phase === 'rollout' && q.v > 3 && !q.blockedBy && leaving(q).in < seconds;

/** Who is in front of a takeoff and will still be there when it arrives? */
export function inFront(p: Plane, planes: readonly Plane[], onRunway: (q: Plane) => boolean): string | null {
  const l = lineOf(p.rwy), way = direction(p.rwy), along = (q: Plane) => onLine(l, q.x, q.z)[0], from = along(p);
  for (const q of planes) {
    if (q === p) continue;
    if (lineOf(q.rwy) !== l) { if (q.alt < 5 && (along(q) - from) * way > 0 && onRunway(q)) return q.id; continue; } // from another runway, on its way over this one
    if (q.phase === 'roll') { if (inTheWay(p, q, 500)) return q.id; continue; }
    if ((along(q) - from) * way <= 0 || q.alt > 5) continue;
    if (q.phase === 'rollout') {
      const gone = leaving(q), far = Math.max(0, (gone.s - from) * way - 60);
      if (onRunway(q) && gone.in > Math.sqrt((2 * far) / 1.9) + 5) return q.id;
    } else if (q.phase === 'entering' ? committed(q) || q.blockedBy === null : q.phase === 'lined' || q.phase === 'crossing' && (!q.crossTo || CONNECTORS[q.crossTo]!.line === l.id) || q.phase === 'flare' || onRunway(q)) return q.id;
  }
  return null;
}
