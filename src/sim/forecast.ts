// When the runway will be in use, as far as anyone can tell now.
import { wakeSeconds, isHeavy } from './aircraft.ts';
import { beside, crossings, direction, lineOf, onLine, type RunwayEnd } from './network.ts';
import { toCrossing, willCross } from './crossing.ts';
import type { Plane } from './plane.ts';
import type { World } from './world.ts';

export interface Slot { plane: string; kind: 'land' | 'depart' | 'cross'; from: number; to: number; heavy: boolean; waiting?: boolean; /** On another runway, which crosses this one. */ over?: boolean }
export interface Fit { from: number; to: number; ok: boolean; spare: number; reason: string; lineUp?: boolean; quick?: boolean }

/** Seconds from now until the plane crosses the threshold. */
export function secondsOut(p: Plane): number {
  if (!p.air) return 0;
  const toGo = p.air.threshold - p.air.s, v = p.type.approach;
  // it slows on the way: most of the last 5 km is flown at approach speed
  return toGo > 5000 ? 5000 / (v + 2) + (toGo - 5000) / Math.max(v, (p.v + v) / 2) : toGo / Math.max(v * 0.95, (p.v + v) / 2);
}
const LANDING = 48;
/** From the clearance to off the ground, and what a big jet needs beyond that, to turn on and to roll (see tools/rolls.ts). */
const ROLL = 44, TURN_ON = 8;
const rollOf = (p: Plane): number => ROLL + (isHeavy(p.type.wake) ? 12 : 0);
/** An arrival breaks off this long before the runway if someone is still on it, and nobody times a call to the second. */
const CLEAR = 16;

/** From the landing threshold through a crossing, at the speed of a landing roll. */
const THROUGH = 30;
/** What comes over this runway from the ones that cross it. */
function over(world: World, end: RunwayEnd): Slot[] {
  const line = lineOf(end), out: Slot[] = [], others = new Set(crossings(line).map((c) => c.line));
  for (const p of world.planes) {
    if (!others.has(lineOf(p.rwy))) continue;
    const put = (kind: Slot['kind'], from: number, to: number) => out.push({ plane: p.id, kind, from, to, heavy: false, over: true });
    if (p.phase === 'final' || p.phase === 'pattern') { const s = secondsOut(p); put('land', s, s + THROUGH); }
    else if (willCross(p, line)) put(p.arrival ? 'land' : 'depart', 0, Math.max(2, toCrossing(p, line)! / Math.max(p.phase === 'roll' ? 45 : 25, p.v)));
    else if (!p.arrival && p.takeoff && (p.phase === 'lined' || p.phase === 'entering')) put('depart', 0, 40);
  }
  return out;
}
/** Everyone who will be on this runway, its own planes and those that go over it. */
export function slots(world: World, end: RunwayEnd = world.end): Slot[] {
  const line = lineOf(end), out: Slot[] = over(world, end);
  for (const p of world.planes) {
    if (world.crossingLine(p) !== line && (lineOf(p.rwy) !== line || p.phase === 'crossing')) continue;
    const heavy = isHeavy(p.type.wake) || p.type.wake === 'b757';
    const t = world.time - p.since;
    if (p.phase === 'final' || p.phase === 'pattern') { const s = secondsOut(p); out.push({ plane: p.id, kind: 'land', from: s, to: s + LANDING, heavy }); }
    else if (p.phase === 'flare') out.push({ plane: p.id, kind: 'land', from: 0, to: LANDING - 4, heavy });
    else if (p.phase === 'rollout') out.push({ plane: p.id, kind: 'land', from: 0, to: p.v < 1 ? 60 : Math.max(6, LANDING - 8 - t), heavy });
    else if (p.phase === 'crossing') out.push({ plane: p.id, kind: 'cross', from: 0, to: Math.max(4, 26 - t), heavy: false });
    else if (p.phase === 'entering') out.push({ plane: p.id, kind: 'depart', from: 0, to: Math.max(10, 20 - t) + rollOf(p), heavy, waiting: !p.takeoff });
    else if (p.phase === 'lined') out.push({ plane: p.id, kind: 'depart', from: 0, to: rollOf(p) + 3, heavy, waiting: !p.takeoff });
    else if (p.phase === 'roll') out.push({ plane: p.id, kind: 'depart', from: 0, to: Math.max(4, rollOf(p) - t), heavy });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** The order that fits right now, if any does. */
export const advised = (f: Fit | null): 'takeoff' | 'lineup' | 'immediate' | null => (!f ? null : f.ok ? 'takeoff' : f.lineUp ? 'lineup' : f.quick ? 'immediate' : null);
/** Is this plane also getting ready to leave, but behind the first, which goes before it? */
function behind(p: Plane, q: Plane | undefined): boolean {
  if (!q || p.phase === 'holding' || q.rwy !== p.rwy || (q.phase !== 'entering' && q.phase !== 'lined')) return false;
  const l = lineOf(p.rwy), ahead = (onLine(l, p.x, p.z)[0] - onLine(l, q.x, q.z)[0]) * direction(p.rwy); return Math.abs(ahead) > 45 ? ahead > 0 : p.phase === q.phase ? q.since > p.since : p.phase === 'lined';
}
/** Would this departure fit if it were cleared this moment? */
export function fitNow(world: World, p: Plane, hurry = false): Fit | null {
  if (p.phase !== 'holding' && p.phase !== 'lined' && p.phase !== 'entering') return null;
  const all = slots(world, p.rwy).filter((s) => s.plane !== p.id && !behind(p, world.plane(s.plane)));
  const getOn = p.phase === 'holding' ? (hurry ? 16 : 22) + (isHeavy(p.type.wake) ? TURN_ON : 0) : p.phase === 'lined' ? 3 : 10;
  const free = Math.max(0, ...all.filter((s) => s.from <= 0).map((s) => s.to));
  const wake = Math.max(0, ...world.rolls(p).map((last) => wakeSeconds(last.plane.type.wake, p.type.wake) - (world.time - last.at) - Math.min(getOn, p.phase === 'holding' ? 22 : p.phase === 'lined' ? 1 : 5)));
  const from = 0, roll = rollOf(p), to = getOn + roll + CLEAR - (hurry ? 5 : 0);
  const next = all.find((s) => s.from > 0);
  const spare = (next?.from ?? 999) - to;
  const first = all.find((s) => s.waiting);
  if (first) return { from, to, ok: false, spare: -1, reason: `Wait: ${first.plane} is ahead on the runway` };
  // behind a landing plane it can already line up, unless another departure is on its way to the same spot
  const landed = !all.some((s) => s.from <= 0 && s.kind === 'depart' && !s.over) && all.find((s) => s.from <= 0 && s.kind === 'land' && world.plane(s.plane)?.phase === 'rollout');
  const after = (next?.from ?? 999) - free - roll - CLEAR - 3; // the time left when the one that landed is off and this one has gone
  if (free > getOn + 2 && landed && p.phase === 'holding' && after - Math.max(0, wake - free) < (isHeavy(p.type.wake) ? 28 : 10)) return { from, to, ok: false, spare: after, reason: `Wait: ${next!.plane} is too close behind ${landed.plane}` };
  if (free > getOn + 2 && landed && p.phase === 'holding') return { from, to, ok: false, spare: -(free - getOn), reason: `Line up now, go when ${landed.plane} is off`, lineUp: true };
  if (free > getOn + 2) return { from, to, ok: false, spare: -(free - getOn), reason: `Runway busy for ${Math.round(free)} s` };
  // one that has its clearance on the runway beside this one, but is not rolling yet
  const pair = world.planes.find((q) => q !== p && q.takeoff && (q.phase === 'lined' || q.phase === 'entering') && beside(lineOf(p.rwy), lineOf(q.rwy)) && (wakeSeconds(q.type.wake, p.type.wake) || wakeSeconds(p.type.wake, q.type.wake)));
  if (pair) return { from, to, ok: false, spare: -1, reason: `Wait: ${pair.id} goes first, and wake drifts across` };
  if (wake > 1) return { from, to, ok: false, spare: -wake, reason: `Wake: wait ${Math.round(wake)} s` };
  if (spare < 0 && !hurry && !(isHeavy(p.type.wake) && p.phase === 'holding') && fitNow(world, p, true)?.ok) return { from, to, ok: false, spare, reason: 'Only an immediate takeoff fits', quick: true };
  if (spare < 0) return { from, to, ok: false, spare, reason: `Gap too small: ${Math.round(next!.from)} s, needs ${Math.round(to)} s` };
  return { from, to, ok: true, spare, reason: next && spare < 200 ? `Fits with ${Math.round(spare)} s to spare` : 'Runway is yours' };
}
