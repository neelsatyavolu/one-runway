// The weather of a shift. Most keep one sky throughout; an open shift can have a whole day of it, planned ahead from its seed:
// fog that burns off, rain that comes through, a wind that turns the airport round.
import { KT } from './aircraft.ts';
import { CODE } from './airport.ts';
import { FLOWS } from './network.ts';
import { STEP, type World } from './world.ts';

/** `cloud`, `fog`, `rain` and `gust` from 0 to 1; `wind` in knots down the runway in use. */
export interface Sky { cloud: number; fog: number; rain: number; wind: number; gust: number }
/** An hour of the day, then cloud, fog, rain, wind and gusts. In between, one passes into the next. */
type Key = readonly [hour: number, cloud: number, fog: number, rain: number, wind: number, gust: number];
/** `flows`: from which hour the airport works which way. The first holds from midnight. */
interface Day { id: string; keys: readonly Key[]; flows: readonly (readonly [number, string])[] }

const HOUR = 3600, DAY = 24 * HOUR;
/** Every day begins and ends like this, so that one runs into the next. */
const NIGHT: Sky = { cloud: 0.3, fog: 0, rain: 0, wind: 5, gust: 0.1 };

const SAN: readonly Day[] = [
  { id: 'marine layer', flows: [[0, '27']], keys: [[3, 0.75, 0.2, 0, 3, 0], [5, 0.92, 0.75, 0, 3, 0], [7.4, 0.92, 0.7, 0, 3, 0], [8.8, 0.88, 0.15, 0, 5, 0.1], [10.5, 0.55, 0, 0, 8, 0.2], [12, 0.2, 0, 0, 11, 0.3], [17, 0.25, 0, 0, 11, 0.3], [20, 0.75, 0.1, 0, 6, 0.1], [22, 0.85, 0.3, 0, 4, 0]] },
  { id: 'front', flows: [[0, '27'], [9.7, '09'], [14.6, '27']], keys: [[5, 0.4, 0, 0, 4, 0.1], [7.5, 0.72, 0, 0, 5, 0.2], [9, 0.9, 0.05, 0.12, 6, 0.4], [10.5, 0.96, 0.15, 0.45, 13, 0.7], [12.3, 1, 0.2, 0.9, 17, 1], [13.4, 0.95, 0.12, 0.5, 14, 0.8], [14.4, 0.85, 0.05, 0.1, 9, 0.5], [15.2, 0.6, 0, 0, 14, 0.6], [18, 0.4, 0, 0, 12, 0.4], [21, 0.25, 0, 0, 7, 0.2]] },
  { id: 'santa ana', flows: [[0, '09'], [11.2, '27']], keys: [[3, 0.05, 0, 0, 8, 0.3], [6, 0.05, 0, 0, 12, 0.6], [9.5, 0.05, 0, 0, 10, 0.5], [11, 0.08, 0, 0, 5, 0.2], [13, 0.1, 0, 0, 9, 0.3], [18, 0.12, 0, 0, 8, 0.2]] },
  { id: 'showers', flows: [[0, '27']], keys: [[5, 0.55, 0, 0, 7, 0.3], [7.4, 0.72, 0, 0, 8, 0.3], [7.9, 0.92, 0.05, 0.5, 12, 0.6], [8.5, 0.72, 0, 0, 10, 0.4], [11, 0.5, 0, 0, 12, 0.4], [12.6, 0.9, 0.08, 0.7, 15, 0.8], [13.5, 0.7, 0, 0, 12, 0.5], [16, 0.55, 0, 0, 13, 0.4], [16.7, 0.9, 0.05, 0.4, 13, 0.6], [17.5, 0.5, 0, 0, 10, 0.3], [21, 0.4, 0, 0, 6, 0.2]] },
  { id: 'evening fog', flows: [[0, '27']], keys: [[6, 0.35, 0.05, 0, 4, 0], [11, 0.1, 0, 0, 9, 0.2], [16, 0.2, 0, 0, 10, 0.2], [18.2, 0.7, 0.15, 0, 7, 0.1], [19.6, 0.92, 0.75, 0, 4, 0], [22.6, 0.92, 0.8, 0, 3, 0]] },
];
/** In low cloud or fog nobody at San Francisco sees the plane beside them, so only one of the 28s takes landings. */
const SFO: readonly Day[] = [
  { id: 'morning fog', flows: [[0, 'west'], [3.5, 'fog'], [9.6, 'west']], keys: [[3, 0.8, 0.3, 0, 4, 0], [5, 0.95, 0.8, 0, 4, 0], [8.2, 0.92, 0.7, 0, 5, 0], [9.6, 0.85, 0.2, 0, 7, 0.1], [11, 0.5, 0, 0, 10, 0.2], [13, 0.2, 0, 0, 14, 0.3], [18, 0.2, 0, 0, 15, 0.3], [21, 0.3, 0, 0, 9, 0.2]] },
  { id: 'karl', flows: [[0, 'west'], [17.2, 'fog'], [23, 'west']], keys: [[6, 0.3, 0, 0, 5, 0.1], [11, 0.1, 0, 0, 10, 0.2], [14.5, 0.2, 0, 0, 17, 0.4], [16.4, 0.72, 0.2, 0, 18, 0.4], [17.8, 0.94, 0.8, 0, 16, 0.3], [21.5, 0.94, 0.75, 0, 11, 0.1], [23, 0.7, 0.2, 0, 7, 0.1]] },
  { id: 'storm', flows: [[0, 'west'], [8.8, 'fog'], [14.8, 'west']], keys: [[5, 0.45, 0, 0, 5, 0.1], [7.6, 0.72, 0.02, 0, 7, 0.3], [9, 0.92, 0.1, 0.2, 9, 0.5], [11, 1, 0.22, 0.85, 14, 0.9], [13.2, 0.95, 0.15, 0.55, 13, 0.8], [14.6, 0.84, 0.05, 0.08, 14, 0.6], [16, 0.55, 0, 0, 16, 0.5], [20, 0.35, 0, 0, 10, 0.3]] },
  { id: 'showers', flows: [[0, 'west']], keys: [[6, 0.5, 0, 0, 8, 0.3], [8.4, 0.72, 0, 0, 10, 0.3], [9, 0.8, 0.02, 0.45, 14, 0.6], [9.8, 0.6, 0, 0, 13, 0.4], [13, 0.5, 0, 0, 15, 0.4], [14.1, 0.8, 0.02, 0.6, 18, 0.7], [15, 0.6, 0, 0, 16, 0.4], [18.8, 0.8, 0.02, 0.35, 14, 0.5], [19.7, 0.4, 0, 0, 10, 0.2]] },
  { id: 'fine', flows: [[0, 'west']], keys: [[6, 0.35, 0.05, 0, 5, 0.1], [9, 0.15, 0, 0, 7, 0.1], [13, 0.3, 0, 0, 14, 0.3], [17, 0.45, 0, 0, 16, 0.3], [21, 0.3, 0, 0, 9, 0.2]] },
];
/** Atlanta: fog before sunrise, storms in the afternoon, and fronts that turn the airport to the east for a while. */
const ATL: readonly Day[] = [
  { id: 'storms', flows: [[0, 'west']], keys: [[5, 0.3, 0.05, 0, 3, 0], [9, 0.25, 0, 0, 5, 0.1], [13, 0.5, 0, 0, 8, 0.3], [15.2, 0.75, 0, 0, 10, 0.5], [15.8, 1, 0.12, 0.95, 18, 1], [16.7, 0.95, 0.1, 0.5, 11, 0.5], [17.6, 0.7, 0, 0, 7, 0.2], [18.6, 0.95, 0.1, 0.7, 13, 0.7], [19.5, 0.6, 0, 0, 6, 0.2], [22, 0.35, 0, 0, 4, 0.1]] },
  { id: 'morning fog', flows: [[0, 'west']], keys: [[3, 0.6, 0.3, 0, 2, 0], [5.5, 0.9, 0.75, 0, 2, 0], [7.6, 0.85, 0.65, 0, 3, 0], [9, 0.6, 0.1, 0, 5, 0.1], [11, 0.3, 0, 0, 6, 0.2], [16, 0.35, 0, 0, 8, 0.2], [21, 0.2, 0, 0, 4, 0]] },
  { id: 'wedge', flows: [[0, 'east'], [13.6, 'west']], keys: [[4, 0.9, 0.1, 0, 7, 0.2], [7, 0.95, 0.15, 0.2, 9, 0.3], [9.5, 0.95, 0.12, 0.4, 10, 0.4], [11.5, 0.88, 0.05, 0.05, 7, 0.2], [13.3, 0.7, 0, 0, 4, 0.1], [16, 0.45, 0, 0, 8, 0.2], [20, 0.3, 0, 0, 5, 0.1]] },
  { id: 'front', flows: [[0, 'east'], [10.2, 'west']], keys: [[5, 0.6, 0, 0, 7, 0.3], [8, 0.85, 0, 0.05, 9, 0.5], [9.2, 1, 0.12, 0.8, 12, 0.9], [10, 0.92, 0.05, 0.3, 7, 0.6], [11, 0.6, 0, 0, 14, 0.7], [15, 0.25, 0, 0, 14, 0.5], [20, 0.1, 0, 0, 7, 0.2]] },
  { id: 'fine', flows: [[0, 'west']], keys: [[6, 0.15, 0.05, 0, 3, 0], [11, 0.25, 0, 0, 6, 0.1], [16, 0.4, 0, 0, 8, 0.2], [21, 0.15, 0, 0, 4, 0]] },
];
const DAYS = { ksan: SAN, ksfo: SFO, katl: ATL }[CODE];

/** The plan of the day that begins at the last midnight: never the same twice running. */
export function dayOf(seed: number, clock: number): Day {
  const n = Math.floor(clock / DAY), at = (seed % 997) + 997;
  return DAYS[(at + n * (1 + (at % (DAYS.length - 1)))) % DAYS.length]!;
}
export function skyAt(seed: number, clock: number): Sky {
  const { keys } = dayOf(seed, clock), h = (clock % DAY) / HOUR, { cloud, fog, rain, wind, gust } = NIGHT, still = [cloud, fog, rain, wind, gust] as const;
  const all: readonly Key[] = [[0, ...still], ...keys, [24, ...still]], i = all.findIndex((k) => k[0] > h), a = all[i - 1]!, b = all[i]!, f = (h - a[0]) / (b[0] - a[0]), mix = (k: 1 | 2 | 3 | 4 | 5) => a[k] + (b[k] - a[k]) * f;
  return { cloud: mix(1), fog: mix(2), rain: mix(3), wind: mix(4), gust: mix(5) };
}
export const flowAt = (seed: number, clock: number): string => dayOf(seed, clock).flows.findLast(([h]) => h * HOUR <= clock % DAY)![1];

export type Kind = 'fog' | 'mist' | 'heavy rain' | 'rain' | 'light rain' | 'overcast' | 'some cloud' | 'clear';
export const kindOf = (s: Sky): Kind => (s.fog > 0.5 ? 'fog' : s.rain > 0.6 ? 'heavy rain' : s.rain > 0.25 ? 'rain' : s.rain > 0.04 ? 'light rain' : s.fog > 0.18 ? 'mist' : s.cloud > 0.7 ? 'overcast' : s.cloud > 0.3 ? 'some cloud' : 'clear');
/** What of it matters to the work. */
const matter = (s: Sky): 'fog' | 'rain' | 'dry' => (s.fog > 0.5 ? 'fog' : s.rain > 0.04 ? 'rain' : 'dry');

const about = (clock: number): string => { const m = Math.round((clock % DAY) / 300) * 5; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const lands = (flow: string): string => { const { arrive } = FLOWS[flow]!; return arrive.length > 1 ? `Runways ${arrive.join(' and ')}` : `Runway ${arrive[0]}`; };
/** The next change that matters, up to four hours ahead. */
export function outlook(w: World): string | null {
  if (!w.scenario.changes) return null;
  const now = matter(w.sky), flow = w.turnTo ?? w.flowName;
  for (let t = w.clock + 60; t < w.clock + 4 * HOUR; t += 60) {
    const then = matter(skyAt(w.skySeed, t)), next = flowAt(w.skySeed, t);
    if (next !== flow && !same(flow, next)) return `${lands(next)} from about ${about(t)}`;
    if (then !== now) return now === 'dry' || then !== 'dry' ? `${then === 'fog' ? 'Fog' : 'Rain'} from about ${about(t)}` : `${now === 'fog' ? 'Fog lifts' : 'Rain ends'} about ${about(t)}`;
  }
  return null;
}
/** Do both send planes out by the same ends? Then one can follow the other without emptying the airport. */
const same = (a: string, b: string): boolean => FLOWS[a]!.depart.every((e) => FLOWS[b]!.depart.includes(e));

const TELLS: Readonly<Record<string, string>> = {
  'dry fog': 'Fog is on the field', 'rain fog': 'Fog is on the field', 'fog dry': 'The fog has lifted', 'dry rain': 'Rain has reached the airport. Landing planes need longer to stop', 'fog rain': 'Rain has reached the airport. Landing planes need longer to stop', 'rain dry': 'The rain has passed. The runway dries over the next few minutes',
};
/** Seconds ahead that the tower hears of a turn. */
const NOTICE = 600;

/** The sky of this moment, and what it means for the runways. */
export function stepWeather(w: World, tick: number): void {
  if (w.scenario.changes && tick % 40 === 0) {
    const was = matter(w.sky); w.sky = skyAt(w.skySeed, w.clock); const now = matter(w.sky);
    if (was !== now) { w.note('sky', [], TELLS[`${was} ${now}`]!, 0); w.toldOf = null; }
    const soon = matter(skyAt(w.skySeed, w.clock + NOTICE)); if (soon !== now && soon !== 'dry' && w.toldOf !== soon) { w.toldOf = soon; w.note('sky', [], soon === 'fog' ? 'Fog is rolling in, and reaches the field in about ten minutes' : 'Rain is on its way, and reaches the field in about ten minutes', 0); }
    if (w.turning === null) w.headwind = Math.round(w.sky.wind) * KT;
  }
  if (tick % 20 === 0) { const to = Math.min(1, w.sky.rain * 2.2), s = STEP * 20; w.wet += (to - w.wet) * Math.min(1, s / (to > w.wet ? 90 : 480)); if (w.wet < 0.004) w.wet = 0; }
  if (tick % 20 === 0 || w.turning !== null) turnRunway(w);
}

/** Which way the airport should work just now. */
function wanted(w: World): string {
  const { switchAt, runway, changes } = w.scenario;
  if (changes) return flowAt(w.skySeed, w.clock);
  return switchAt !== null && w.time - w.opened >= switchAt ? FLOWS[runway]!.turnsTo ?? w.flowName : w.flowName;
}
/** The wind turns: everyone already on the way uses the old runway, then the airport reverses. */
function turnRunway(w: World): void {
  if (w.scenario.changes && w.turning === null) {
    const soon = flowAt(w.skySeed, w.clock + NOTICE);
    if (soon !== w.flowName && !same(soon, w.flowName) && w.warnedOf !== soon) { w.warnedOf = soon; w.note('sky', [], `The wind is turning. ${lands(soon)} opens in about ten minutes`, 0); }
  }
  const next = w.turnTo ?? wanted(w); if (next === w.flowName) return;
  if (same(w.flowName, next)) {
    const fewer = FLOWS[next]!.arrive.length < w.flow.arrive.length; w.flowName = next; w.flow = FLOWS[next]!;
    w.note('sky', [], fewer ? `Low cloud: from now on planes land on ${w.end} only` : `The cloud is up again: planes land on ${w.flow.arrive.join(' and ')}`, 0); return;
  }
  if (w.turning === null) {
    w.turning = w.time; w.turnTo = next; w.traffic.paused = true;
    w.note('switch', [], `Wind turning. Clear everyone on runway ${w.end}, then runway ${FLOWS[next]!.arrive[0]} opens`, 0);
  }
  w.headwind = Math.max(-4 * KT, w.headwind - STEP * 0.03);
  const busy = w.planes.some((p) => !['gate', 'parked', 'taxiIn', 'climb'].includes(p.phase) || p.phase === 'climb' && p.alt < 180);
  const crossing = w.planes.some((p) => p.phase === 'taxiIn' && p.drive?.nodes.some((n, i) => n.id.startsWith('H:') && n.s > p.drive!.s && p.drive!.nodes[i + 1]?.id.startsWith('H:')));
  if (busy || crossing) return;
  const took = w.time - w.turning, bonus = Math.max(50, Math.round((420 - took) / 10) * 10);
  w.turning = w.turnTo = w.warnedOf = null;
  w.flowName = next; w.flow = FLOWS[next]!;
  for (const p of w.planes) if (p.phase !== 'climb') p.rwy = w.flow.depart[0]!;
  w.headwind = (w.scenario.changes ? Math.round(w.sky.wind) : w.scenario.wind) * KT;
  w.traffic.paused = false;
  w.traffic.hurry();
  w.note('switch', [], `Runway ${w.end} is open`, bonus);
}
/** How well tyres hold: a wet runway takes a good quarter off the braking. */
export const grip = (w: World): number => 1 - 0.28 * w.wet;
