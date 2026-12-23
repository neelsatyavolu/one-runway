// Planes left on the north ramp and the cargo apron for the day. They are scenery: the simulation knows nothing of them.
import { typeOf } from '../sim/aircraft.ts';
import type { Plane } from '../sim/plane.ts';

const still = (n: number, airline: string, typeId: string, x: number, z: number, h: number): Plane => ({
  id: `stored-${n}`, airline, type: typeOf(typeId), city: '', arrival: true, rwy: '', phase: 'parked', since: -1e6, born: n * 7,
  x, z, alt: 0, h, pitch: 0, roll: 0, steer: 0, v: 0, climb: 0, power: 0, flaps: 0, gear: 1, brakes: 1, spoilers: 0, reverse: 0, mass: 5e4,
  stand: '', drive: null, air: null, held: new Set(), speedMode: 'normal', cleared: false, exit: null, exitChosen: false,
  hustle: false, routed: false, holdPosition: false, takeoff: false, crossTo: null, lineupSpot: 0, waiting: 0,
  blockedBy: null, due: 1e9, leave: 0, asked: 0, touchdown: null, delay: 0, goarounds: 0, timeline: {},
});
const NORTH = -Math.PI / 2;
export const STORED: readonly Plane[] = [
  still(1, 'SWA', 'b738', 1696, -212, NORTH), still(2, 'SWA', 'b38m', 1417, -212, NORTH), still(3, 'ASA', 'b39m', 1604, -212, NORTH), still(4, 'UAL', 'b739', 1650, -212, NORTH), still(5, 'DAL', 'a321', 1742, -212, NORTH), still(6, 'EJA', 'c68a', 1800, -206, NORTH + 0.5), still(7, 'EJA', 'c68a', 1826, -206, NORTH + 0.5), still(8, 'EJA', 'e55p', 1850, -206, NORTH + 0.5),
  still(11, 'EJA', 'c68a', 1458, -204, NORTH + 0.6), still(12, 'EJA', 'e55p', 1482, -204, NORTH + 0.6), still(13, 'EJA', 'c68a', 1505, -204, NORTH + 0.6),
  still(9, 'FDX', 'b763', 1670, -528, -1.8), still(10, 'FDX', 'b763', 1588, -592, -1.85),
];
