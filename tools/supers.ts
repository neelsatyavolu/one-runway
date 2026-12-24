// Follows the A380s through a real day with nobody but the autopilot. AIRPORT=ksfo node --experimental-strip-types tools/supers.ts <seed>
import { Autopilot } from '../src/sim/autopilot.ts'; import { OPEN, openShift } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const open = openShift(OPEN), w = new World({ ...open, start: 12.6 * 3600 }, Number(process.argv[2] ?? 1)), a = new Autopilot(w), was = new Map<string, string>();
const clock = () => { const m = Math.floor(w.clock / 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
while (w.time < 6.2 * 3600) {
  w.step(); a.step(); if (w.over) { console.log(clock(), 'over', w.over, w.crash?.planes); w.keepOn(); }
  for (const p of w.planes) if (p.type.wake === 'super' && was.get(p.id) !== p.phase) { was.set(p.id, p.phase); console.log(clock(), p.id, p.phase, p.stand, p.rwy, p.arrival ? 'from' : 'to', p.city); }
}
console.log('landed', w.stats.landed, 'departed', w.stats.departed, 'conflicts', w.stats.conflicts);
