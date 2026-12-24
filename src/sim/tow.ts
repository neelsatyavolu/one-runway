// Tugs that nobody has to clear: a plane comes to a gate from the far stands in time for its flight, and one with hours to go
// makes room for a landing that has no gate. Without them flights would be missing from the day.
import { typeOf } from './aircraft.ts';
import { AIRLINES } from './airlines.ts';
import { STANDS } from './network.ts';
import type { Plane } from './plane.ts';
import { FLIGHTS, type Flight } from './traffic.ts';

/** Is the player looking at this spot? The page says so; a plane never comes or goes before their eyes. */
export const eyes: { seen: (x: number, z: number) => boolean } = { seen: () => false };
export const unseen = (stand: string): boolean => !eyes.seen(...STANDS[stand]!.stop);

const DAY = 86400;
/** Seconds before its flight that a plane is brought over: at the earliest, and at the latest. */
export const BRING: readonly [number, number] = [3000, 240];
/** With longer than this to go, a plane can be taken away again, seconds. */
const LONG = 4500;
/** The arrivals that have to be in before this departure can stand at a gate: the one whose plane it is, and one with the same number. */
let from: Map<string, Flight[]> | null = null; // made on first use: the timetable is read by a file that needs this one
export function before(id: string): readonly Flight[] {
  if (!from) {
    from = new Map(); const out = new Map(FLIGHTS.filter((f) => !f.arrival).map((f) => [f.id, f.at]));
    for (const f of FLIGHTS) if (f.arrival) for (const k of new Set([f.id, f.then])) if (out.has(k) && (out.get(k)! - f.at + DAY) % DAY < DAY / 2) from.set(k, [...(from.get(k) ?? []), f]);
  }
  return from.get(id) ?? [];
}

/** The plane that can best give its gate to this flight, if there is one: the last of them to leave, or one with no flight at all. */
export function makesRoom(planes: readonly Plane[], f: Flight, wait: (p: Plane) => number): Plane | undefined {
  const areas = AIRLINES.find((l) => l.code === f.paint)!.area.split('/'), span = typeOf(f.type).span;
  return planes.filter((p) => { const s = STANDS[p.stand]!; return (p.phase === 'gate' && p.due > 1e8 || p.phase === 'parked') && areas.includes(s.area) && s.span >= span - 0.5 && (span > 70 || s.span < 70) && wait(p) > LONG && unseen(p.stand); })
    .sort((a, b) => wait(b) - wait(a))[0];
}
