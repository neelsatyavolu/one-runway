import { CODE } from './airport.ts';

export interface Scenario {
  id: string; name: string; line: string;
  seed: number;
  start: number; // seconds since midnight
  minutes: number;
  /** Which way the airport works at the start: one of the network's flows. */
  runway: string;
  wind: number; // knots down the runway in use
  gust: number; // 0..1
  /** Seconds between arrivals and between departures becoming ready, at the start and the end. */
  arrivals: readonly [number, number];
  departures: readonly [number, number];
  parked: number; // planes at the gates at the start
  queue: number; // most departures away from the gates at once
  heavies: number; // 0..1
  fog: number; // 0 clear .. 1 thick
  cloud: number; // 0..1
  rain?: number; // 0..1
  /** The weather goes through a day of its own instead of staying as it is above. */
  changes?: boolean;
  curfew: number | null; // seconds since midnight
  assist: boolean; // planes taxi by the usual route when not told otherwise
  calm?: boolean; // no pilot asks for anything out of turn
  switchAt: number | null; // seconds into the shift when the wind turns
  target: number; // score for a good shift
  /** Flights come and go at their real times, rather than at the shift's own pace. */
  asScheduled?: boolean;
  /** Played on past its end: its score no longer counts against the others. */
  extended?: boolean;
  /** Best scores are kept under this name when it is not the id. */
  slot?: string;
  lives?: number; // the shift ends at this many close calls
}

const at = (h: number, m = 0) => h * 3600 + m * 60;

const KSAN: readonly Scenario[] = [
  { id: 'first-light', name: 'First Light', line: 'A quiet morning to learn the ropes', seed: 7, start: at(7, 5), minutes: 10, runway: '27', wind: 5, gust: 0.1, arrivals: [120, 100], departures: [120, 100], parked: 30, queue: 3, heavies: 0.05, fog: 0.05, cloud: 0.25, curfew: null, assist: true, switchAt: null, target: 600 },
  { id: 'bay-breeze', name: 'Bay Breeze', line: 'A steady afternoon at full stretch', seed: 16, start: at(15, 10), minutes: 15, runway: '27', wind: 11, gust: 0.35, arrivals: [125, 98], departures: [118, 92], parked: 34, queue: 6, heavies: 0.12, fog: 0, cloud: 0.35, curfew: null, assist: false, switchAt: null, target: 1300 },
  { id: 'marine-layer', name: 'Marine Layer', line: 'Fog hides the final as the big jets come in from Europe and Hawaii', seed: 50, start: at(15, 40), minutes: 15, runway: '27', wind: 4, gust: 0.05, arrivals: [150, 122], departures: [140, 112], parked: 32, queue: 5, heavies: 0.3, fog: 0.85, cloud: 0.9, curfew: null, assist: false, switchAt: null, target: 1250 },
  { id: 'turnaround', name: 'Turnaround', line: 'The wind swings and the runway reverses', seed: 1, start: at(11, 5), minutes: 18, runway: '27', wind: 7, gust: 0.5, arrivals: [140, 112], departures: [132, 105], parked: 32, queue: 5, heavies: 0.1, fog: 0, cloud: 0.6, curfew: null, assist: false, switchAt: 4 * 60, target: 1300 },
  { id: 'last-call', name: 'Last Call', line: 'Get everyone out before the 23:30 curfew', seed: 49, start: at(23, 8), minutes: 22, runway: '27', wind: 6, gust: 0.15, arrivals: [190, 240], departures: [70, 60], parked: 34, queue: 8, heavies: 0.2, fog: 0.05, cloud: 0.2, curfew: at(23, 30), assist: false, switchAt: null, target: 1700 },
  { id: 'open-shift', name: 'Open Shift', line: 'The real day from first light, and it never ends', seed: 0, start: at(6, 30), minutes: Infinity, runway: '27', wind: 9, gust: 0.3, arrivals: [140, 95], departures: [135, 92], parked: 34, queue: 7, heavies: 0.15, fog: 0, cloud: 0.4, curfew: null, assist: false, switchAt: null, target: 3000 },
];
/** San Francisco: pairs land on the 28s and departures cross in front of them from the 1s. */
const KSFO: readonly Scenario[] = [
  { id: 'sfo-golden-hour', name: 'Golden Gate', line: 'A gentle start: pairs land on 28L and 28R, departures cross between them', seed: 2, start: at(13, 20), minutes: 12, runway: 'west', wind: 9, gust: 0.15, arrivals: [115, 100], departures: [95, 80], parked: 46, queue: 5, heavies: 0.05, fog: 0, cloud: 0.2, curfew: null, assist: true, switchAt: null, target: 1450 },
  { id: 'sfo-rush', name: 'Morning Rush', line: 'Fifty departures an hour, all of them through the crossing', seed: 34, start: at(9, 30), minutes: 15, runway: 'west', wind: 12, gust: 0.3, arrivals: [92, 78], departures: [72, 60], parked: 60, queue: 9, heavies: 0.08, fog: 0, cloud: 0.3, curfew: null, assist: false, switchAt: null, target: 2400 },
  { id: 'sfo-karl', name: 'Karl', line: 'The fog rolls over the hills and closes one arrival runway', seed: 3, start: at(17, 30), minutes: 15, runway: 'fog', wind: 14, gust: 0.2, arrivals: [125, 108], departures: [90, 74], parked: 50, queue: 7, heavies: 0.12, fog: 0.85, cloud: 0.95, curfew: null, assist: false, switchAt: null, target: 2000 },
  { id: 'sfo-long-haul', name: 'Long Haul', line: 'The midday departures to Asia and Europe, heavy after heavy', seed: 12, start: at(12, 5), minutes: 22, runway: 'west', wind: 10, gust: 0.25, arrivals: [115, 98], departures: [92, 78], parked: 56, queue: 8, heavies: 0.4, fog: 0, cloud: 0.4, curfew: null, assist: false, switchAt: null, target: 2800 },
  { id: 'sfo-red-eye', name: 'Red Eye', line: 'The last big wave, to Sydney, Taipei and Seoul, in the dark', seed: 19, start: at(22, 50), minutes: 22, runway: 'west', wind: 7, gust: 0.1, arrivals: [165, 190], departures: [82, 66], parked: 47, queue: 9, heavies: 0.35, fog: 0, cloud: 0.15, curfew: null, assist: false, switchAt: null, target: 2300 },
  { id: 'open-shift', name: 'Open Shift', line: 'The real day from first light, and it never ends', seed: 0, start: at(6, 30), minutes: Infinity, runway: 'west', wind: 11, gust: 0.3, arrivals: [100, 80], departures: [84, 66], parked: 56, queue: 10, heavies: 0.12, fog: 0, cloud: 0.3, curfew: null, assist: false, switchAt: null, target: 4500 },
];
/** Atlanta: only its two northern runways, at the pace of the real thing, with somebody else on ground control. */
const KATL: readonly Scenario[] = [
  { id: 'atl-peach', name: 'Sweet Tea', line: 'A gentle start: 26R lands, 26L departs, and landings cross behind takeoffs', seed: 2, start: at(20, 5), minutes: 12, runway: 'west', wind: 6, gust: 0.1, arrivals: [140, 118], departures: [120, 100], parked: 50, queue: 6, heavies: 0.05, fog: 0, cloud: 0.25, curfew: null, assist: false, calm: true, switchAt: null, target: 1500 },
  { id: 'atl-bank', name: 'The Bank', line: 'The morning wave: a plane down, a plane out, every minute and a half', seed: 5, start: at(8, 35), minutes: 15, runway: 'west', wind: 8, gust: 0.25, arrivals: [112, 98], departures: [98, 84], parked: 66, queue: 9, heavies: 0.04, fog: 0, cloud: 0.4, curfew: null, assist: false, switchAt: null, target: 2200 },
  { id: 'atl-storm', name: 'Thunderstorm', line: 'An afternoon storm soaks the runways and slows everyone down', seed: 7, start: at(16, 30), minutes: 15, runway: 'west', wind: 15, gust: 0.8, arrivals: [140, 122], departures: [115, 98], parked: 58, queue: 9, heavies: 0.12, fog: 0.12, cloud: 1, rain: 0.85, curfew: null, assist: false, switchAt: null, target: 2000 },
  { id: 'atl-transatlantic', name: 'Transatlantic', line: 'The evening departures to Europe, heavy after heavy', seed: 9, start: at(17, 0), minutes: 22, runway: 'west', wind: 7, gust: 0.15, arrivals: [128, 110], departures: [105, 90], parked: 58, queue: 9, heavies: 0.35, fog: 0, cloud: 0.3, curfew: null, assist: false, switchAt: null, target: 2700 },
  { id: 'atl-switch', name: 'About Face', line: 'The wind goes round to the east, and so does the airport', seed: 11, start: at(12, 10), minutes: 20, runway: 'west', wind: 7, gust: 0.4, arrivals: [130, 112], departures: [112, 95], parked: 58, queue: 8, heavies: 0.08, fog: 0, cloud: 0.6, curfew: null, assist: false, switchAt: 4 * 60, target: 2300 },
  { id: 'open-shift', name: 'Open Shift', line: 'The real day from first light, and it never ends', seed: 0, start: at(6, 30), minutes: Infinity, runway: 'west', wind: 8, gust: 0.2, arrivals: [115, 98], departures: [98, 84], parked: 60, queue: 10, heavies: 0.08, fog: 0, cloud: 0.3, curfew: null, assist: false, switchAt: null, target: 4500 },
];
export const SCENARIOS: readonly Scenario[] = { ksan: KSAN, ksfo: KSFO, katl: KATL }[CODE];
export const scenarioOf = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[1]!;

/** What the player picks for an open shift, and what each pick means. */
export const TRAFFIC = { real: { name: 'As scheduled', gap: 1, target: 4500 },  light: { name: 'Light', gap: 1.4, target: 4500 }, steady: { name: 'Steady', gap: 1, target: 3000 }, rush: { name: 'Rush', gap: 0.82, target: 1600 } } as const;
export const SKY = { changing: { name: 'Changing', cloud: 0.3, fog: 0 }, clear: { name: 'Clear', cloud: 0.1, fog: 0 }, cloudy: { name: 'Cloudy', cloud: 0.75, fog: 0.1 }, fog: { name: 'Fog', cloud: 0.9, fog: 0.8 }, rain: { name: 'Rain', cloud: 0.95, fog: 0.12 } } as const;
export const HOUR = { morning: { name: 'Morning', start: at(6, 30) }, afternoon: { name: 'Afternoon', start: at(14) }, evening: { name: 'Sunset', start: at(17, 45) }, night: { name: 'Night', start: at(20) } } as const;
export interface OpenShift { traffic: keyof typeof TRAFFIC; sky: keyof typeof SKY; hour: keyof typeof HOUR }
export const OPEN: OpenShift = { traffic: 'real', sky: 'changing', hour: 'morning' };
export const isOpenShift = (o: unknown): o is OpenShift => { const q = o as OpenShift | null; return !!q && typeof q === 'object' && ([[TRAFFIC, q.traffic], [SKY, q.sky], [HOUR, q.hour]] as const).every(([all, k]) => typeof k === 'string' && Object.hasOwn(all, k)); };
export function openShift(o: OpenShift): Scenario {
  const s = scenarioOf('open-shift'), t = TRAFFIC[o.traffic], sky = SKY[o.sky], by = (r: readonly [number, number]) => [r[0] * t.gap, r[1] * t.gap] as const;
  // in fog San Francisco lands on one runway: its two are too close together to use blind
  return { ...s, changes: o.sky === 'changing', rain: o.sky === 'rain' ? 0.55 : 0, runway: CODE === 'ksfo' && (sky.fog > 0.5 || o.sky === 'rain') ? 'fog' : s.runway, start: HOUR[o.hour].start, cloud: sky.cloud, fog: sky.fog, arrivals: by(s.arrivals), departures: by(s.departures), target: t.target, asScheduled: o.traffic === 'real', slot: o.traffic === 'steady' ? s.id : `${s.id}:${o.traffic}` };
}
