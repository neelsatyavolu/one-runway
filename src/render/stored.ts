// Planes left on the north ramp and the cargo apron for the day. They are scenery: the simulation knows nothing of them.
import { typeOf } from '../sim/aircraft.ts';
import { CLOSED } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import { ATL, SFO } from './site.ts';

const still = (n: number, airline: string, typeId: string, x: number, z: number, h: number): Plane => ({
  id: `stored-${n}`, airline, type: typeOf(typeId), city: '', arrival: true, rwy: '', phase: 'parked', since: -1e6, born: n * 7,
  x, z, alt: 0, h, pitch: 0, roll: 0, steer: 0, v: 0, climb: 0, power: 0, flaps: 0, gear: 1, brakes: 1, spoilers: 0, reverse: 0, mass: 5e4,
  stand: '', drive: null, air: null, held: new Set(), speedMode: 'normal', cleared: false, exit: null, exitChosen: false,
  hustle: false, routed: false, holdPosition: false, takeoff: false, crossTo: null, lineupSpot: 0, waiting: 0,
  blockedBy: null, due: 1e9, leave: 0, asked: 0, touchdown: null, delay: 0, goarounds: 0, timeline: {},
});
const NORTH = -Math.PI / 2;
/** At San Francisco: a plane at every gate that is out of use, and what stands on the freight and business ramps. */
const PAINT: Readonly<Record<string, readonly [string, string]>> = { A: ['UAL', 'b789'], B: ['SWA', 'b738'], C: ['DAL', 'a321'], E: ['UAL', 'b739'], G: ['UAL', 'b39m'] };
/** Gates that stay empty: planes pushed back or taxiing pass through where one would stand. */
const BARE: ReadonlySet<string> = new Set(['B2', 'B3', 'B4', 'C1', 'C3', 'E2', 'E3']);
const sfo = (): Plane[] => [
  ...CLOSED.filter((s) => !BARE.has(s.id)).map((s, i) => { const [line, type] = PAINT[s.id[0]!]!; return { ...still(i + 1, line, s.id === 'A3' || s.id === 'A1' ? 'b739' : type === 'b789' ? 'b739' : type, s.stop[0], s.stop[1], s.heading), stand: s.id }; }),
  still(31, 'FDX', 'b763', 1655, -622, 0), still(32, 'FDX', 'b763', 1655, -392, 0),
  still(34, 'UAL', 'b772', 1010, -380, NORTH), still(35, 'UAL', 'b739', 1100, -380, NORTH), still(36, 'UAL', 'b789', 1200, -400, NORTH), still(37, 'UAL', 'a320', 1240, -520, 0), still(38, 'UAL', 'b752', 1120, -520, 0.1),
  still(41, 'EJA', 'c68a', 690, -262, NORTH), still(42, 'EJA', 'e55p', 716, -262, NORTH), still(43, 'EJA', 'c68a', 742, -262, NORTH),
];
/** At Atlanta: the southern half of every concourse, which the other tower crew looks after, and the freight and business ramps' own. */
const FLEET: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  T: [['DAL', 'b712'], ['AAL', 'b738'], ['DAL', 'a321']], A: [['DAL', 'b739'], ['DAL', 'a321'], ['DAL', 'b752']], B: [['DAL', 'b739'], ['DAL', 'b712'], ['DAL', 'a320']], C: [['DAL', 'crj9'], ['SWA', 'b738'], ['DAL', 'b712'], ['SWA', 'b737']],
  D: [['DAL', 'crj9'], ['DAL', 'b739'], ['DAL', 'bcs1']], E: [['DAL', 'a333'], ['DAL', 'b764'], ['DAL', 'b763']], F: [['DAL', 'a359'], ['KAL', 'b77w'], ['DAL', 'a339']],
};
const atl = (): Plane[] => CLOSED.map((s, i) => { const all = FLEET[s.id[0]!]!, [line, type] = all[i % all.length]!; return { ...still(i + 1, line, type, s.stop[0], s.stop[1], s.heading), stand: s.id }; });
export const STORED: readonly Plane[] = ATL ? atl() : SFO ? sfo() : [
  still(1, 'SWA', 'b738', 1696, -212, NORTH), still(2, 'SWA', 'b38m', 1417, -212, NORTH), still(3, 'ASA', 'b39m', 1604, -212, NORTH), still(4, 'UAL', 'b739', 1650, -212, NORTH), still(5, 'DAL', 'a321', 1742, -212, NORTH), still(6, 'EJA', 'c68a', 1800, -206, NORTH + 0.5), still(7, 'EJA', 'c68a', 1826, -206, NORTH + 0.5), still(8, 'EJA', 'e55p', 1850, -206, NORTH + 0.5),
  still(11, 'EJA', 'c68a', 1458, -204, NORTH + 0.6), still(12, 'EJA', 'e55p', 1482, -204, NORTH + 0.6), still(13, 'EJA', 'c68a', 1505, -204, NORTH + 0.6),
  still(9, 'FDX', 'b763', 1670, -528, -1.8), still(10, 'FDX', 'b763', 1588, -592, -1.85),
];
/** Some of Atlanta's do not stay: they come and go on the southern runways. */
export const SOUTH = ATL ? await import('./southside.ts').then(({ Southside }) => new Southside(Southside.gates.map((id) => STORED.find((p) => p.stand === id)!))) : null;
