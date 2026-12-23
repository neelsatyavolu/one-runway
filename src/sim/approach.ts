// The way in: a downwind leg, a turn onto base, a turn onto final, and the speeds and heights flown.
import { FT, KT, NM } from './aircraft.ts';
import { flying, powerFor, spool } from './flight.ts';
import { type P2, Path, clamp, lerp, wrap } from './geom.ts';
import { type RunwayEnd, direction, heading, lineOf, offLine, onLine } from './network.ts';
import type { Plane } from './plane.ts';

export const PATTERN_WIDTH = 5600;
export const PATTERN_HEIGHT = 2600 * FT;
export const BASE = 11200; // metres from the threshold where the base leg is flown
export const FURTHEST_BASE = 21000;
export const NEAREST_BASE = 7400;
export const EXTEND = 2200;
const TURN = 1700;
/** The wheels are aimed this far past the threshold. */
const AIM = 330;

/** Distance from the threshold, along the final approach, to abeam a place. */
export const outFrom = (end: RunwayEnd, x: number, z: number): number => { const l = lineOf(end); return (l.thresholds[end]! - onLine(l, x, z)[0]) * direction(end); };
/** The place this far out from the threshold and this far across. */
export const placeAt = (end: RunwayEnd, out: number, across = 0): P2 => { const l = lineOf(end); return offLine(l, l.thresholds[end]! - out * direction(end), across); };

export function wayIn(end: RunwayEnd, from: readonly P2[], base: number, side: 1 | -1) {
  const w = PATTERN_WIDTH * side, length = lineOf(end).length;
  const path = new Path([...from, placeAt(end, base, w), placeAt(end, base), placeAt(end, -length)], TURN, 120);
  // the threshold is a known way back from the end of the straight final leg
  return { path, s: 0, threshold: path.length - length, base, side };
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

export function flyIn(p: Plane, headwind: number, gust: number, dt: number): void {
  const a = p.air!, end = p.rwy;
  const toGo = a.threshold - a.s;
  const h = a.path.at(a.s).h;
  const wind = headwind * Math.cos(h - heading(end)); // positive when it slows the plane
  const air = p.v + wind;
  const wanted = speedWanted(p, toGo);
  // height: hold the pattern height until the glide path comes down to it
  const level = Math.min(PATTERN_HEIGHT, glideHeight(end, toGo));
  const glide = toGo < glideDistance(end) ? -Math.tan((lineOf(end).glide[end]! * Math.PI) / 180) : 0;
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
  p.roll += (clamp(Math.atan((p.v * p.v * turn) / 9.81), -0.5, 0.5) + gust * 0.02 - p.roll) * Math.min(1, dt * 0.9);
  // nose up more when slow
  p.pitch += (p.climb + 0.035 + 0.075 * p.flaps + gust * 0.004 - p.pitch) * Math.min(1, dt * 1.2);
}

const glideDistance = (end: RunwayEnd): number => PATTERN_HEIGHT / Math.tan((lineOf(end).glide[end]! * Math.PI) / 180) - AIM;
export const milesOut = (p: Plane): number => (p.air ? (p.air.threshold - p.air.s) / NM : 0);

/** Can the base turn still be moved, and to where? */
export function baseRange(p: Plane): { now: number; canMove: boolean } {
  const out = outFrom(p.rwy, p.x, p.z), across = onLine(lineOf(p.rwy), p.x, p.z)[1];
  const now = Math.max(NEAREST_BASE, out + TURN + 250);
  return { now, canMove: p.phase === 'pattern' && Math.abs(across) > PATTERN_WIDTH * 0.97 && out < p.air!.base - TURN - 150 };
}
/** Metres since it came into the airspace, whatever it was told on the way. */
export const flown = (p: Plane): number => (p.air ? (p.air.flown ?? 0) + p.air.s : 0);
export function moveBase(p: Plane, base: number): void {
  p.air = { ...wayIn(p.rwy, [placeAt(p.rwy, outFrom(p.rwy, p.x, p.z), PATTERN_WIDTH * p.air!.side)], base, p.air!.side), flown: flown(p) };
}
