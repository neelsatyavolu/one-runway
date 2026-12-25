// A real day under every kind of weather, worked by the autopilot: turns of the runway, crashes, go-arounds and who was late.
// AIRPORT=ksfo node --experimental-strip-types tools/weather.ts <seed> [start hour] [hours]
import { Autopilot } from '../src/sim/autopilot.ts'; import { OPEN, openShift } from '../src/sim/scenario.ts'; import { dayOf, kindOf, outlook } from '../src/sim/weather.ts'; import { World } from '../src/sim/world.ts';
const [seed, hour, hours] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 6.5), Number(process.argv[4] ?? 16)], w = new World({ ...openShift(OPEN), start: hour * 3600, lives: Infinity }, seed), a = new Autopilot(w);
const hm = (t: number) => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`; let crashes = 0, seen = 0, kind = '', turning = 0, stuck = 0; const by: string[] = [], still = new Map<string, number>();
while (w.time < hours * 3600) {
  w.step(); a.step(); if (w.turning !== null) turning += 0.05;
  if (w.over) { if (w.over === 'crash') { crashes++; console.log('  crash', hm(w.clock), w.crash?.planes); } w.keepOn(); }
  for (; seen < w.events.length; seen++) { const e = w.events[seen]!; if (e.kind === 'sky' || e.kind === 'switch') by.push(`  ${hm(w.scenario.start + e.at)} ${e.text}${e.points ? ` +${e.points}` : ''}`); }
  const k = kindOf(w.sky); if (k !== kind && Math.round(w.time / 0.05) % 200 === 0) { kind = k; by.push(`  ${hm(w.clock)} [${k}, ${Math.round(w.sky.wind)} kt, wet ${w.wet.toFixed(2)}; ${outlook(w) ?? 'no change in sight'}]`); }
  for (const p of w.planes) { if (['taxiOut', 'taxiIn', 'crossing', 'holding', 'rollout'].includes(p.phase) && p.v < 0.3) { const t = (still.get(p.id) ?? 0) + 0.05; still.set(p.id, t); if (Math.abs(t - 1200) < 0.03) stuck++; } else still.delete(p.id); }
}
console.log(`${dayOf(seed, w.scenario.start).id}: landed ${w.stats.landed} departed ${w.stats.departed} around ${w.stats.goarounds} conflicts ${w.stats.conflicts} crashes ${crashes} still over 20 min ${stuck} turning ${Math.round(turning / 60)} min`); if (process.argv[5] !== 'short') console.log(by.join('\n'));
