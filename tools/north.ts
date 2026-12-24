// AIRPORT=ksfo node --experimental-strip-types tools/north.ts <seed> [minutes]: only freight and business flights to and from the north side mixed into a shift; says what each of them did.
import { Autopilot } from '../src/sim/autopilot.ts'; import { SCENARIOS } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const seed = Number(process.argv[2] ?? 1), w = new World({ ...SCENARIOS[1]!, minutes: Infinity, lives: Infinity }, seed), a = new Autopilot(w), seen = new Map<string, string[]>();
while (w.time < Number(process.argv[3] ?? 60) * 60) { w.step(); a.step(); if (w.over) w.keepOn();
  for (const p of w.planes) if (/^(FDX|EJA)/.test(p.id)) { const l = seen.get(p.id) ?? seen.set(p.id, [p.type.id, p.stand, p.arrival ? `in ${p.rwy}` : 'out']).get(p.id)!, k = p.phase + (p.phase === 'rollout' && p.exit ? ` ${p.exit}` : ''); if (l.at(-1)!.split('@')[0] !== k) l.push(`${k}@${Math.round(w.time)}`); } }
for (const [id, l] of seen) console.log(id, l.join(' '));
console.log('landed', w.stats.landed, 'departed', w.stats.departed, 'around', w.stats.goarounds, 'conflicts', w.stats.conflicts, 'longest wait', Math.max(...w.planes.filter((p) => !p.air && !['gate', 'parked'].includes(p.phase)).map((p) => Math.round(w.time - p.since)), 0));
