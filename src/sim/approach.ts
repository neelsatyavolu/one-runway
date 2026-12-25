// The way in: along one of the FAA's published arrivals, onto the final, and the speeds and heights flown.
import { arrivals } from './airport.ts';
import { FT, KT, NM } from './aircraft.ts';
import { flying, powerFor, spool } from './flight.ts';
import { type P2, Path, clamp, lerp, wrap } from './geom.ts';
import { bank, nod } from './inertia.ts';
import { type RunwayEnd, direction, heading, lineOf, offLine, onLine } from './network.ts';
import type { Air, Plane } from './plane.ts';

export const PATTERN_WIDTH = 5600;
export const PATTERN_HEIGHT = 2600 * FT;
export const BASE = 11200; // metres from the threshold where the base leg is flown
export const FURTHEST_BASE = 21000;
export const NEAREST_BASE = 7400;
export const EXTEND = 2200;
const TURN = 1700;
/** Metres still to fly when a plane joins the game. */
export const LEFT = 26000;
/** A plane that meets the final straight on is called on final this far out. */
const FINAL = 13500;
/** Above where the glide path is met, planes come down by this much per metre from here on in. */
const DESCENT = 0.04, DESCENT_FROM = 17600;
/** S-turns: straight on, out to the side and back, each way this far along the final; done this far from the runway. */
const AHEAD = 1500, WEAVE = 3400, WOVEN = 9300;
/** Where a plane that comes in at an angle meets the final can be moved this far. */
const REJOIN = 4400, NEAREST_JOIN = 11000;

/** A published way in. With `across`, a downwind leg that far from the runway, then base; with `join`, straight to the final, that far out. */
export interface Way { id: string; of: string; side: 1 | -1; across?: number; join?: number; alone?: boolean; level: number; fixes: readonly (readonly [string, number, number])[] }
export const WAYS = arrivals.ways as Record<RunwayEnd, readonly Way[]>;
const CITIES = arrivals.cities as Record<string, string>;
/** The ways a flight could take to a runway, by where it comes from. `alone`: it is the only runway landing, so nobody's final is crossed. Flights from nowhere in particular take any, always the same one. */
export function waysOf(id: string, city: string | undefined, end: RunwayEnd, alone: boolean): readonly Way[] {
  const open = WAYS[end]!.filter((w) => alone || !w.alone), from = city ? CITIES[city] : undefined; if (from) return open.filter((w) => w.of === from);
  return [open[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % open.length]!];
}
/** The wheels are aimed this far past the threshold. */
const AIM = 330;

/** Distance from the threshold, along the final approach, to abeam a place. */
export const outFrom = (end: RunwayEnd, x: number, z: number): number => { const l = lineOf(end); return (l.thresholds[end]! - onLine(l, x, z)[0]) * direction(end); };
/** The place this far out from the threshold and this far across. */
export const placeAt = (end: RunwayEnd, out: number, across = 0): P2 => { const l = lineOf(end); return offLine(l, l.thresholds[end]! - out * direction(end), across); };

/** Along a published arrival, with this much still to fly. */
export function comeIn(end: RunwayEnd, way: Way, left = LEFT): Air {
  const from = way.fixes.map(([, x, z]): P2 => [x, z]), length = lineOf(end).length, more = { side: way.side, way: way.id, level: way.level * FT };
  if (way.join === undefined) { const a = wayIn(end, [...from, placeAt(end, -1500, way.across! * way.side)], BASE, way.side, way.across); return { ...a, ...more, s: a.threshold - left, flown: left - a.threshold }; }
  const path = new Path([...from, placeAt(end, way.join), placeAt(end, -length)], TURN, 120), threshold = path.length - length;
  return { path, s: threshold - left, threshold, base: Math.min(FINAL, way.join), join: way.join, flown: left - threshold, ...more };
}

/** Where that puts it. */
export function comeInAt(end: RunwayEnd, way: Way, left: number): { x: number; z: number } {
  const key = `${end} ${way.id} ${left}`, was = starts.get(key); if (was) return was;
  const a = comeIn(end, way, left), q = { x: a.path.at(a.s).x, z: a.path.at(a.s).z }; starts.set(key, q); return q;
}
const starts = new Map<string, { x: number; z: number }>();

export function wayIn(end: RunwayEnd, from: readonly P2[], base: number, side: 1 | -1, width = PATTERN_WIDTH): Air {
  const w = width * side, length = lineOf(end).length;
  const path = new Path([...from, placeAt(end, base, w), placeAt(end, base), placeAt(end, -length)], TURN, 120);
  // the threshold is a known way back from the end of the straight final leg
  return { path, s: 0, threshold: path.length - length, base, side, width };
}

/** Speed wanted this far from landing. */
export function speedWanted(p: Plane, toGo: number): number {
  const v = p.type.approach, clean = Math.max(200 * KT, v + 45 * KT), mid = Math.max(172 * KT, v + 26 * KT);
  // slow planes come back early, fast ones keep their speed up for as long as is safe
  const [a, b, c] = { slow: [22000, 13500, 9000], normal: [15000, 9800, 5200], fast: [10500, 7600, 3700] }[p.speedMode] as [number, number, number];
  if (toGo > a) return clean;
  if (toGo > b) return lerp(mid, clean, (toGo - b) / (a - b));
  if (toGo > c) return lerp(v, mid, (toGo - c) / (b - c));
  return v;
}

export const glideHeight = (end: RunwayEnd, toGo: number): number => Math.tan((lineOf(end).glide[end]! * Math.PI) / 180) * (toGo + AIM);

/** The height to be at this far from the runway. */
export const heightAt = (end: RunwayEnd, a: Air, toGo: number): number => Math.min(a.level === undefined ? PATTERN_HEIGHT : a.level + Math.max(0, toGo - DESCENT_FROM) * DESCENT, glideHeight(end, toGo));

export function flyIn(p: Plane, headwind: number, gust: number, dt: number): void {
  const a = p.air!, end = p.rwy;
  const toGo = a.threshold - a.s;
  const h = a.path.at(a.s).h;
  const wind = headwind * Math.cos(h - heading(end)); // positive when it slows the plane
  const air = p.v + wind;
  const wanted = speedWanted(p, toGo);
  // height: down slowly, level until the glide path is met, then along it
  const level = heightAt(end, a, toGo), glide = (heightAt(end, a, toGo - 50) - level) / 50;
  const climb = clamp(glide + (level - p.alt) * 0.0022, -0.09, 0.09);
  p.climb += (climb - p.climb) * (1 - Math.exp(-dt / 1.6));
  const config = clamp((190 * KT - air) / (190 * KT - p.type.approach - 4), 0, 1);
  p.flaps += clamp(config - p.flaps, -0.06 * dt, 0.06 * dt);
  const down = toGo < 9200 ? 1 : 0;
  p.gear = clamp(p.gear + (down ? 0.11 : -0.11) * dt, 0, 1);
  const over = air - wanted;
  p.spoilers += (clamp((over - 2.5) / 6, 0, 0.8) - p.spoilers) * Math.min(1, dt * 0.8);
  const shape = { mass: p.mass, airspeed: air, climb: p.climb, power: p.power, flaps: p.flaps, gear: p.gear, speedbrake: p.spoilers };
  p.power = spool(p.power, powerFor(p.type, shape, clamp(-over * 0.16, -1.2, 1.0)), dt);
  p.v += flying(p.type, { ...shape, power: p.power }) * dt;
  a.s += p.v * Math.cos(p.climb) * dt;
  p.alt += p.v * Math.sin(p.climb) * dt;
  const q = a.path.at(a.s), next = a.path.at(a.s + 60);
  p.x = q.x; p.z = q.z;
  const turn = wrap(next.h - q.h) / 60;
  p.h = wrap(p.h + wrap(q.h - p.h) * Math.min(1, dt * 1.4));
  bank(p, clamp(Math.atan((p.v * p.v * turn) / 9.81), -0.5, 0.5) + gust * 0.02, 1.1, dt);
  // nose up more when slow
  nod(p, p.climb + 0.035 + 0.075 * p.flaps + gust * 0.004, 0.8, dt);
}

export const milesOut = (p: Plane): number => (p.air ? (p.air.threshold - p.air.s) / NM : 0);

/** Metres since it came into the airspace, whatever it was told on the way. */
export const flown = (p: Plane): number => (p.air ? (p.air.flown ?? 0) + p.air.s : 0);

/** What a plane can still be told about its way in: a base turn moved on the downwind leg, a different place to meet the final, or S-turns once it is on it. */
export interface Moves { kind: 'downwind' | 'join' | 'straight'; longer: number | null; shorter: number | null }
export function moves(p: Plane): Moves | null {
  const a = p.air; if (!a || p.phase !== 'pattern') return null;
  const out = outFrom(p.rwy, p.x, p.z), across = Math.abs(onLine(lineOf(p.rwy), p.x, p.z)[1]);
  if (a.join === undefined) {
    if (across <= (a.width ?? PATTERN_WIDTH) * 0.97 || out >= a.base - TURN - 150) return null;
    const now = Math.max(NEAREST_BASE, out + TURN + 250); return { kind: 'downwind', longer: a.base < FURTHEST_BASE ? Math.min(FURTHEST_BASE, Math.max(a.base, now) + EXTEND) : null, shorter: now < a.base - 100 ? now : null };
  }
  if (across < 60) return { kind: 'straight', longer: out > AHEAD + 2 * WEAVE + WOVEN ? out : null, shorter: null };
  if (a.threshold - a.s - a.join < 2600 || across < 1200) return null;
  const longer = Math.min(a.join + REJOIN, out + across * 0.15), shorter = Math.max(NEAREST_JOIN, a.join - REJOIN / 2);
  // coming in at a shallow angle there is little to gain that way: it waits for S-turns
  const gain = Math.hypot(out - longer, across) + longer - (a.threshold - a.s);
  return { kind: 'join', longer: longer > a.join + 800 && gain > 1200 ? longer : null, shorter: shorter < a.join - 800 ? shorter : null };
}
/** Still turning onto the line this far across: where the course it is on now meets that line, so that the turn is finished and not cut off. */
export function meets(p: Plane, across: number, l = lineOf(p.rwy)): P2[] {
  const h = p.air!.path.at(p.air!.s).h, t = onLine(l, p.x, p.z)[1], per = onLine(l, p.x + Math.cos(h), p.z + Math.sin(h))[1] - t;
  const far = (across - t) / per; return far > 2 && far < 1000 ? [[p.x + Math.cos(h) * far, p.z + Math.sin(h) * far]] : [];
}
/** Sends it that way: `to` is where the base leg or the meeting with the final goes, metres out. */
export function moveTo(p: Plane, kind: Moves['kind'], to: number): void {
  const a = p.air!, end = p.rwy, out = outFrom(end, p.x, p.z), l = lineOf(end), here: P2 = [p.x, p.z], kept = { flown: flown(p), level: a.level, way: a.way };
  if (kind === 'downwind') { const wide = a.width ?? PATTERN_WIDTH, turn = meets(p, wide * a.side), width = turn.length ? wide : Math.abs(onLine(l, p.x, p.z)[1]); p.air = { ...wayIn(end, [here, ...turn], to, a.side, width), ...kept }; return; }
  const h = a.path.at(a.s).h, on: P2 = [p.x + Math.cos(h) * 900, p.z + Math.sin(h) * 900];
  const points = kind === 'join' ? [here, on, placeAt(end, to)] : [here, ...meets(p, 0), placeAt(end, out - AHEAD), placeAt(end, out - AHEAD - WEAVE, WEAVE * a.side), placeAt(end, out - AHEAD - 2 * WEAVE)];
  const path = new Path([...points, placeAt(end, -l.length)], TURN, 120); p.air = { ...a, ...kept, path, s: 0, threshold: path.length - l.length, join: kind === 'join' ? to : a.join, base: kind === 'join' ? Math.min(FINAL, to) : a.base };
}
