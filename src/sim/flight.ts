// Forces on a plane: thrust, drag, weight, wheels and wind. Speeds are through the air unless named ground.
import type { AircraftType } from './aircraft.ts';
import { clamp } from './geom.ts';
import { KT } from './aircraft.ts';

export const G = 9.81;
const RHO = 1.2;
const CD0 = 0.021;
const INDUCED = 0.043;
const FLAPS = 0.055;
const GEAR = 0.020;
const SPEEDBRAKE = 0.035;
const SPOILERS = 0.09;
const ROLLING = 0.018;
/** Seconds for the engines to follow the levers, up and down. */
const SPOOL_UP = 3.2;
const SPOOL_DOWN = 2.0;
const IDLE = 0.055;

export interface Forces {
  mass: number;
  airspeed: number;
  /** Climb angle, radians. */
  climb: number;
  /** Share of full thrust now being made. */
  power: number;
  flaps: number; // 0..1
  gear: number; // 0..1
  speedbrake: number; // 0..1
}

export const spool = (now: number, wanted: number, dt: number): number =>
  now + (clamp(wanted, IDLE, 1) - now) * (1 - Math.exp(-dt / (wanted > now ? SPOOL_UP : SPOOL_DOWN)));

/** Thrust falls off as the plane speeds up. */
export const thrustAt = (type: AircraftType, power: number, v: number): number =>
  type.thrust * power * (1 - 0.0024 * v + 0.0000045 * v * v);

export function dragAt(type: AircraftType, f: Forces): number {
  const q = 0.5 * RHO * f.airspeed * f.airspeed * type.wing;
  if (q < 1) return 0;
  const cl = (f.mass * G * Math.cos(f.climb)) / q;
  return q * (CD0 + INDUCED * cl * cl + FLAPS * f.flaps + GEAR * f.gear + SPEEDBRAKE * f.speedbrake);
}

/** Acceleration along the flight path, m/s2. */
export const flying = (type: AircraftType, f: Forces): number =>
  (thrustAt(type, f.power, f.airspeed) - dragAt(type, f)) / f.mass - G * Math.sin(f.climb);

/** The power that would hold speed `v` with this climb and shape. */
export const powerFor = (type: AircraftType, f: Forces, accel = 0): number =>
  (dragAt(type, f) + f.mass * (accel + G * Math.sin(f.climb))) / thrustAt(type, 1, f.airspeed);

/** Acceleration on the wheels during a takeoff run. */
export function rolling(type: AircraftType, mass: number, airspeed: number, power: number): number {
  const q = 0.5 * RHO * airspeed * airspeed * type.wing;
  const lift = Math.min(q * 0.5, mass * G);
  const drag = q * (CD0 + FLAPS * 0.35 + GEAR + INDUCED * 0.25);
  return (thrustAt(type, power, airspeed) - drag - ROLLING * (mass * G - lift)) / mass;
}

/** How much spoilers and reverse thrust slow a landing plane, before the brakes do anything. */
export function slowing(type: AircraftType, mass: number, airspeed: number, reverse: boolean): number {
  const q = 0.5 * RHO * airspeed * airspeed * type.wing;
  return (q * (CD0 + FLAPS + GEAR + SPOILERS) + (reverse && airspeed > 32 ? type.thrust * 0.16 : 0)) / mass + ROLLING * G;
}

/** Crews save the engines with less than full thrust when the runway is long enough. */
export const TAKEOFF_POWER = 0.8;

/** Metres from standing still to lifting off, still air. */
export function takeoffRun(type: AircraftType, mass = type.takeoffMass, headwind = 0, power = TAKEOFF_POWER): number {
  let v = 0, x = 0, p = 0.3;
  const dt = 0.05;
  for (let t = 0; t < 90; t += dt) {
    p = spool(p, power, dt);
    v += rolling(type, mass, v + headwind, p) * dt;
    x += v * dt;
    if (v + headwind >= type.rotate + 4 * KT) return x;
  }
  return Infinity;
}
