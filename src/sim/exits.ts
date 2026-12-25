// Which ways off the runway a landing plane can still make.
import { type RunwayEnd, CONNECTORS, direction, LINES, lineOf, onLine, STANDS } from './network.ts';
import { claimOf } from './drive.ts';
import type { Plane } from './plane.ts';
import type { World } from './world.ts';

/** `at`: where it leaves the centreline; `need`: the braking that takes, m/s2. */
export interface Exit { id: string; at: number; need: number }

/** Off the runway, but stopped in the exit before it could take the ground it needs there. */
export const waitsInExit = (p: Plane): boolean => p.arrival && p.phase === 'taxiIn' && !!p.exit && claimOf(p).ahead.includes(`n:H:${p.exit}`);

/** Has a landed plane begun its turn off the centreline? From here on its exit is settled. */
export function turnedOff(p: Plane): boolean {
  if (p.phase !== 'rollout' || !p.exit) return false;
  const l = lineOf(p.rwy);
  return (onLine(l, ...CONNECTORS[p.exit]!.exits[p.rwy]!.path[0]!)[0] - onLine(l, p.x, p.z)[0]) * direction(p.rwy) < 4;
}
/** The hold line this side of the runway, when the way ahead crosses it and nobody has said so yet. */
export function crossingAhead(p: Plane) {
  const d = p.drive!; return p.crossTo ? undefined : d.nodes.find((n, i) => n.id.startsWith('H:') && n.s > d.s + 1 && d.nodes[i + 1]?.id.startsWith('H:'));
}
/** At that line or rolling up to it with nobody in between: only then can it be told to cross. */
export const atCrossing = (p: Plane): boolean => { const n = crossingAhead(p); return !!n && !p.blockedBy && n.s - p.drive!.s < 90; };
/** The hold line on the other side. */
export const farSide = (p: Plane): string | undefined => { const near = crossingAhead(p), d = p.drive!; return near && d.nodes[d.nodes.indexOf(near) + 1]?.id; };

/** With other runways about, planes leave only to their gate's own side: is there an exit there? */
export function reaches(stand: string, end: RunwayEnd): boolean {
  const side = onLine(lineOf(end), ...STANDS[stand]!.stop)[1] > 0 ? 1 : -1; return LINES.length < 2 || Object.values(CONNECTORS).some((c) => c.exits[end] && c.side === side);
}
/** Nearest first. */
export function openExits(world: World, p: Plane, brake: number): Exit[] {
  const d = direction(p.rwy), l = lineOf(p.rwy);
  const onGround = p.phase === 'rollout', side = onLine(l, ...STANDS[p.stand]!.stop)[1] > 0 ? 1 : -1;
  const from = onGround ? onLine(l, p.x, p.z)[0] : l.thresholds[p.rwy]! + d * 480;
  const v = onGround ? p.v : p.type.approach - world.headwind;
  return Object.values(CONNECTORS).flatMap((c) => {
    const e = c.exits[p.rwy];
    if (!e || LINES.length > 1 && c.side !== side) return []; // with other runways about, only off to the gate's own side
    const at = onLine(l, ...e.path[0]!)[0], run = (at - from) * d - (onGround ? 15 : 40);
    if (run < 5) return [];
    const need = (v * v - e.speed ** 2) / (2 * run);
    return need <= brake ? [{ id: c.id, at, need }] : [];
  }).sort((a, b) => (a.at - b.at) * d);
}
/** Over the threshold: the exit the player asked for, unless someone has stopped in it; else the pilot's own choice. */
export function settleExit(w: World, p: Plane): void {
  const was = p.exit, by = was && p.exitChosen ? w.blocks.blocker(`n:H:${was}`, p.id) : null;
  if (p.exitChosen && (!by || (w.plane(by)?.v ?? 0) > 3)) return; // one still rolling will be gone
  const next = w.usualExit(p); if (!next) return;
  p.exitChosen = false; w.takeExit(p, next);
  if (by && p.exit !== was) w.say(p, `${p.id}, ${by} is in ${was}, taking ${p.exit}`);
}
