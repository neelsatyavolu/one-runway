// One plane and everything the game knows about it. The simulation owns and updates these; the
// rest of the game only reads them.
import type { AircraftType } from './aircraft.ts';
import type { Path } from './geom.ts';
import type { RunwayEnd } from './network.ts';
import type { BlockSpan, Route } from './routes.ts';

export type Phase =
  | 'pattern' // on the way in, before lining up with the runway
  | 'final' | 'flare' | 'rollout'
  | 'goaround'
  | 'taxiIn' | 'parked'
  | 'gate' // boarding, or waiting for room to push back
  | 'push' | 'ready' // pushed back, waiting for a taxi route
  | 'taxiOut' | 'holding' // at the hold line
  | 'crossing'
  | 'entering' | 'lined' | 'roll' | 'climb';

/** A planned way over the ground and how far along it the plane is. */
export interface Drive {
  path: Path;
  /** Distance of the nose gear (of the main gear while pushed back) along the path. */
  s: number;
  reverse: boolean;
  spans: readonly BlockSpan[]; // in path distance
  /** Path distance up to which the ground is reserved. */
  clearTo: number;
  /** Something is right in front: the crew brakes whatever they were told. */
  brakeFor: string | null;
  /** The nose gear stops here. */
  stopAt: number;
  limits: Float32Array; // top speed at each path point
  route: Route | null;
  /** Path distance of each route node. */
  nodes: readonly { id: string; s: number }[];
  brake: number;
}

export interface Air { path: Path; s: number; threshold: number; base: number; side: 1 | -1; /** Metres on earlier ways, before this one. */ flown?: number; /** How far across its downwind leg is. */ width?: number; /** Where it meets the final, if it comes straight to it. */ join?: number; /** Metres up where it meets the glide path. */ level?: number; /** The published arrival it follows. */ way?: string }

export type SpeedMode = 'slow' | 'normal' | 'fast';

export interface Plane {
  id: string; // callsign, SWA1423
  airline: string; // livery code
  city: string; // where it comes from or goes to; empty when nobody knows
  type: AircraftType;
  arrival: boolean;
  /** The runway it lands on or leaves from. */
  rwy: RunwayEnd;
  phase: Phase;
  since: number; // when the phase began
  born: number;

  x: number; z: number; alt: number; // nose gear on the runway frame; height of the wheels
  h: number; pitch: number; roll: number;
  steer: number;
  v: number; // over the ground
  climb: number; // flight path angle
  /** How fast the speed, the nose and the wings are changing just now. */
  pull?: number; nodding?: number; tipping?: number;
  power: number; flaps: number; gear: number; brakes: number; spoilers: number; reverse: number;
  mass: number;

  stand: string;
  drive: Drive | null;
  air: Air | null;
  held: Set<string>;

  speedMode: SpeedMode;
  cleared: boolean; // to land
  exit: string | null; // connector chosen for leaving the runway
  exitChosen: boolean; // by the player
  hustle: boolean; // expedite, or immediate takeoff
  routed: boolean; // the player (or the assistant) has given a way to taxi
  holdPosition: boolean;
  /** Its crew has not yet seen the plane it will have to stop for. */
  late?: boolean;
  takeoff: boolean; // cleared
  crossTo: string | null;
  lineupSpot: number; // path distance where it stops when only lining up
  waiting: number; // seconds spent waiting for the player
  blockedBy: string | null;
  stood?: number; // seconds at a standstill on the taxiways
  due: number; // departure: planned pushback; arrival: planned landing
  leave: number; // departure: heading after takeoff
  asked: number; // last time the pilot called about waiting
  touchdown: number | null; // when the wheels met the runway
  delay: number; // pilot reaction before starting to roll
  goarounds: number;
  timeline: Partial<Record<Phase, number>>;
}

export const AIRBORNE: ReadonlySet<Phase> = new Set(['pattern', 'final', 'flare', 'goaround', 'climb']);
export const TAXIING: ReadonlySet<Phase> = new Set(['taxiIn', 'taxiOut', 'crossing']);
export const tailLength = (p: Plane): number => p.type.length - p.type.nose;
