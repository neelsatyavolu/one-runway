// When the runway will be in use, as far as anyone can tell now.
import { wakeSeconds } from './aircraft.ts';
import type { Plane } from './plane.ts';
import type { World } from './world.ts';

export interface Slot { plane: string; kind: 'land' | 'depart' | 'cross'; from: number; to: number; heavy: boolean; waiting?: boolean }
export interface Fit { from: number; to: number; ok: boolean; spare: number; reason: string; lineUp?: boolean; quick?: boolean }

/** Seconds from now until the plane crosses the threshold. */
export function secondsOut(p: Plane): number {
  if (!p.air) return 0;
  const toGo = p.air.threshold - p.air.s, v = p.type.approach;
  // it slows on the way: most of the last 5 km is flown at approach speed
  return toGo > 5000 ? 5000 / (v + 2) + (toGo - 5000) / Math.max(v, (p.v + v) / 2) : toGo / Math.max(v * 0.95, (p.v + v) / 2);
}
const LANDING = 48;
const ROLL = 44;
/** An arrival breaks off this long before the runway if someone is still on it, and nobody times a call to the second. */
const CLEAR = 16;

export function slots(world: World): Slot[] {
  const out: Slot[] = [];
  for (const p of world.planes) {
    const heavy = p.type.wake === 'heavy' || p.type.wake === 'b757';
    const t = world.time - p.since;
    if (p.phase === 'final' || p.phase === 'pattern') { const s = secondsOut(p); out.push({ plane: p.id, kind: 'land', from: s, to: s + LANDING, heavy }); }
    else if (p.phase === 'flare') out.push({ plane: p.id, kind: 'land', from: 0, to: LANDING - 4, heavy });
    else if (p.phase === 'rollout') out.push({ plane: p.id, kind: 'land', from: 0, to: p.v < 1 ? 60 : Math.max(6, LANDING - 8 - t), heavy });
    else if (p.phase === 'crossing') out.push({ plane: p.id, kind: 'cross', from: 0, to: Math.max(4, 26 - t), heavy: false });
    else if (p.phase === 'entering') out.push({ plane: p.id, kind: 'depart', from: 0, to: Math.max(10, 20 - t) + ROLL, heavy, waiting: !p.takeoff });
    else if (p.phase === 'lined') out.push({ plane: p.id, kind: 'depart', from: 0, to: ROLL + 3, heavy, waiting: !p.takeoff });
    else if (p.phase === 'roll') out.push({ plane: p.id, kind: 'depart', from: 0, to: Math.max(4, ROLL - t), heavy });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** The order that fits right now, if any does. */
export const advised = (f: Fit | null): 'takeoff' | 'lineup' | 'immediate' | null => (!f ? null : f.ok ? 'takeoff' : f.lineUp ? 'lineup' : f.quick ? 'immediate' : null);
/** Would this departure fit if it were cleared this moment? */
export function fitNow(world: World, p: Plane, hurry = false): Fit | null {
  if (p.phase !== 'holding' && p.phase !== 'lined' && p.phase !== 'entering') return null;
  const all = slots(world).filter((s) => s.plane !== p.id);
  const getOn = p.phase === 'holding' ? (hurry ? 16 : 22) : p.phase === 'lined' ? 3 : 10;
  const free = Math.max(0, ...all.filter((s) => s.from <= 0).map((s) => s.to));
  const last = world.lastRoll;
  const wake = last ? wakeSeconds(last.plane.type.wake, p.type.wake) - (world.time - last.at) - Math.min(getOn, p.phase === 'holding' ? 22 : p.phase === 'lined' ? 1 : 5) : 0;
  const from = 0, roll = ROLL + (p.type.wake === 'heavy' ? 12 : 0), to = getOn + roll + CLEAR - (hurry ? 5 : 0);
  const next = all.find((s) => s.from > 0);
  const spare = (next?.from ?? 999) - to;
  const first = all.find((s) => s.waiting);
  if (first) return { from, to, ok: false, spare: -1, reason: `Wait: ${first.plane} is ahead on the runway` };
  // behind a landing plane it can already line up, unless another departure is on its way to the same spot
  const landed = !all.some((s) => s.from <= 0 && s.kind === 'depart') && all.find((s) => s.from <= 0 && s.kind === 'land' && world.plane(s.plane)?.phase === 'rollout');
  const after = (next?.from ?? 999) - free - roll - CLEAR - 3; // the time left when the one that landed is off and this one has gone
  if (free > getOn + 2 && landed && p.phase === 'holding' && after < 10) return { from, to, ok: false, spare: after, reason: `Wait: ${next!.plane} is too close behind ${landed.plane}` };
  if (free > getOn + 2 && landed && p.phase === 'holding') return { from, to, ok: false, spare: -(free - getOn), reason: `Line up now, go when ${landed.plane} is off`, lineUp: true };
  if (free > getOn + 2) return { from, to, ok: false, spare: -(free - getOn), reason: `Runway busy for ${Math.round(free)} s` };
  if (wake > 1) return { from, to, ok: false, spare: -wake, reason: `Wake: wait ${Math.round(wake)} s` };
  if (spare < 0 && !hurry && !(p.type.wake === 'heavy' && p.phase === 'holding') && fitNow(world, p, true)?.ok) return { from, to, ok: false, spare, reason: 'Only an immediate takeoff fits', quick: true };
  if (spare < 0) return { from, to, ok: false, spare, reason: `Gap too small: ${Math.round(next!.from)} s, needs ${Math.round(to)} s` };
  return { from, to, ok: true, spare, reason: next && spare < 200 ? `Fits with ${Math.round(spare)} s to spare` : 'Runway is yours' };
}
