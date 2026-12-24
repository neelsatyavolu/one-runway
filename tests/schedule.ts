// Runs the airport by its timetable and compares what flew with what should have. The airport comes from AIRPORT, set before this is loaded.
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { FLIGHTS } from '../src/sim/traffic.ts';
import { World } from '../src/sim/world.ts';

export { FLIGHTS };
const DAY = 86400, LEAD = 420;
const apart = (a: number, b: number) => Math.abs(((((a - b + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2);
export function fly(hour: number, hours: number, seed: number) {
  const w = new World({ ...SCENARIOS.find((s) => s.id === 'open-shift')!, start: hour * 3600, lives: Infinity, asScheduled: true }, seed), pilot = new Autopilot(w);
  const when = new Map<string, number>(), wrong = new Set<string>(), key = (id: string, arrival: boolean) => `${id} ${arrival ? 'in' : 'out'}`, plan = new Map(FLIGHTS.map((f) => [key(f.id, f.arrival), f]));
  while (w.time < hours * 3600) {
    w.step(); pilot.step(); if (w.over) w.keepOn();
    for (const p of w.planes) {
      const k = key(p.id, p.arrival), f = plan.get(k); if (!f) continue;
      if (f.type !== p.type.id || f.city !== p.city || f.paint !== p.airline) wrong.add(`${k}: ${p.type.id} ${p.city}, not ${f.type} ${f.city}`);
      if (!when.has(k) && (p.arrival ? p.air : p.phase === 'push')) when.set(k, w.clock + (p.arrival ? LEAD : 0));
    }
  }
  const due = FLIGHTS.filter((f) => f.at > hour * 3600 + LEAD && f.at < (hour + hours) * 3600 - 2400), missing = due.filter((f) => !when.has(key(f.id, f.arrival))).map((f) => key(f.id, f.arrival));
  return { due: due.length, missing, wrong: [...wrong], off: [...when].filter(([k, t]) => apart(t, plan.get(k)!.at) > 4000).map(([k]) => k), crash: w.crash };
}
