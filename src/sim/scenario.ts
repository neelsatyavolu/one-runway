import type { RunwayEnd } from './network.ts';

export interface Scenario {
  id: string; name: string; line: string;
  seed: number;
  start: number; // seconds since midnight
  minutes: number;
  runway: RunwayEnd;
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
  curfew: number | null; // seconds since midnight
  assist: boolean; // planes taxi by the usual route when not told otherwise
  switchAt: number | null; // seconds into the shift when the wind turns
  target: number; // score for a good shift
}

const at = (h: number, m = 0) => h * 3600 + m * 60;

export const SCENARIOS: readonly Scenario[] = [
  { id: 'first-light', name: 'First Light', line: 'A quiet morning to learn the ropes', seed: 11, start: at(6, 40), minutes: 12, runway: '27', wind: 5, gust: 0.1, arrivals: [210, 170], departures: [220, 170], parked: 9, queue: 3, heavies: 0.05, fog: 0.05, cloud: 0.25, curfew: null, assist: true, switchAt: null, target: 900 },
  { id: 'bay-breeze', name: 'Bay Breeze', line: 'A steady afternoon at full stretch', seed: 27, start: at(15, 10), minutes: 20, runway: '27', wind: 11, gust: 0.35, arrivals: [150, 112], departures: [140, 105], parked: 16, queue: 6, heavies: 0.12, fog: 0, cloud: 0.35, curfew: null, assist: false, switchAt: null, target: 2600 },
  { id: 'marine-layer', name: 'Marine Layer', line: 'Fog off the ocean hides the final approach', seed: 58, start: at(8, 20), minutes: 20, runway: '27', wind: 4, gust: 0.05, arrivals: [175, 140], departures: [160, 125], parked: 14, queue: 5, heavies: 0.12, fog: 0.85, cloud: 0.9, curfew: null, assist: false, switchAt: null, target: 2200 },
  { id: 'turnaround', name: 'Turnaround', line: 'The wind swings and the runway reverses', seed: 93, start: at(11, 5), minutes: 24, runway: '27', wind: 7, gust: 0.5, arrivals: [170, 135], departures: [160, 125], parked: 14, queue: 5, heavies: 0.1, fog: 0, cloud: 0.6, curfew: null, assist: false, switchAt: 9 * 60, target: 2400 },
  { id: 'last-call', name: 'Last Call', line: 'Get everyone out before the 23:30 curfew', seed: 41, start: at(23, 8), minutes: 24, runway: '27', wind: 6, gust: 0.15, arrivals: [190, 240], departures: [70, 60], parked: 20, queue: 8, heavies: 0.2, fog: 0.05, cloud: 0.2, curfew: at(23, 30), assist: false, switchAt: null, target: 2700 },
  { id: 'open-shift', name: 'Open Shift', line: 'Your traffic, your weather, no end', seed: 0, start: at(17, 0), minutes: 600, runway: '27', wind: 9, gust: 0.3, arrivals: [140, 95], departures: [135, 92], parked: 18, queue: 7, heavies: 0.15, fog: 0, cloud: 0.4, curfew: null, assist: false, switchAt: null, target: 5000 },
];
export const scenarioOf = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[1]!;
