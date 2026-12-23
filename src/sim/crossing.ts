// Runways that cross: who is about to go through the crossing.
import { CONNECTORS, type Line, crossings, direction, lineOf, onLine } from './network.ts';
import { type Plane, tailLength } from './plane.ts';

/** From here in a landing can no longer be broken off. */
export const COMMITTED_TO_LAND = 0.34 * 1852;
/** Metres past the middle of the crossing at which the tail is out of the other plane's way. */
const PAST = 45;
/** Metres along its own runway this plane still has to go to be through the crossing with `line`; null when they do not meet. */
export function toCrossing(q: Plane, line: Line): number | null {
  const own = lineOf(q.rwy), x = crossings(own).find((c) => c.line === line); if (!x) return null;
  return (x.s - onLine(own, q.x, q.z)[0]) * direction(q.rwy) + PAST + tailLength(q);
}
/** Landing or taking off on another runway, too far along to stop, and not through the crossing yet. */
export function willCross(q: Plane, line: Line): boolean {
  const rolling = q.phase === 'roll' || q.phase === 'climb' && q.alt < 90, landing = q.phase === 'flare' || q.phase === 'rollout' || q.phase === 'final' && q.cleared && q.air!.threshold - q.air!.s < COMMITTED_TO_LAND;
  if (!rolling && !landing || lineOf(q.rwy) === line) return false;
  const left = toCrossing(q, line); if (left === null || left < 0) return false;
  // one that turns off before the crossing never gets there
  const exit = landing && q.exit ? CONNECTORS[q.exit]!.exits[q.rwy] : null; if (!exit) return true;
  const own = lineOf(q.rwy), x = crossings(own).find((c) => c.line === line)!; return (onLine(own, ...exit.path[0]!)[0] - x.s) * direction(q.rwy) > -PAST;
}
