import { KT } from './aircraft.ts';
import { TAKEOFF_POWER, flying, spool } from './flight.ts';
import { clamp, wrap } from './geom.ts';
import { bank as lean, nod } from './inertia.ts';
import { heading, lineOf, onLine } from './network.ts';
import type { Plane } from './plane.ts';

/** One step of the climb away from the runway: speed first, then height, then the turn on course. */
export function climbOut(p: Plane, gust: number, headwind: number, dt: number): void {
  const air = p.v + headwind, want = p.type.rotate + 16 * KT + (p.alt > 450 ? 45 * KT : 0);
  p.gear = p.alt > 14 ? Math.max(0, p.gear - dt * 0.12) : 1;
  p.flaps = p.alt > 300 ? Math.max(0, p.flaps - dt * 0.03) : p.flaps;
  p.power = spool(p.power, p.alt > 460 ? 0.72 : p.hustle ? 1 : TAKEOFF_POWER + 0.04, dt);
  const shape = { mass: p.mass, airspeed: air, climb: 0, power: p.power, flaps: p.flaps, gear: p.gear, speedbrake: 0 };
  // spare thrust goes into height once the speed is there
  const spare = flying(p.type, shape) / 9.81;
  const wanted = clamp(spare * (air > want ? 1 : 0.62) + (air - want) * 0.004, 0.02, 0.24);
  p.climb += (wanted - p.climb) * (1 - Math.exp(-dt / 2.4));
  p.v += flying(p.type, { ...shape, climb: p.climb }) * dt;
  const l = lineOf(p.rwy), s = onLine(l, p.x, p.z)[0], past = Math.max(-s, s - l.length);
  const dir = heading(p.rwy);
  const turn = past > 1400 && p.alt > 180 ? wrap(dir + p.leave - p.h) : 0;
  const bank = clamp(turn * 1.4, -0.36, 0.36);
  lean(p, bank + gust * 0.03, 1.8, dt);
  p.h = wrap(p.h + ((9.81 * Math.tan(p.roll)) / Math.max(p.v, 50)) * dt * (turn ? 1 : 0));
  const flat = p.v * Math.cos(p.climb) * dt;
  p.x += Math.cos(p.h) * flat; p.z += Math.sin(p.h) * flat;
  p.alt += p.v * Math.sin(p.climb) * dt;
  nod(p, p.climb + 0.07 + 0.09 * Math.exp(-p.alt / 40), 1.1, dt); // the nose keeps coming up as the wheels leave the ground
}
