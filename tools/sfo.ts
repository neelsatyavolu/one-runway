// AIRPORT=ksfo node --experimental-strip-types tools/sfo.ts [shift] [seed] [minutes]: plays a shift with the autopilot and says how it went, minute by minute at the end of each five.
import { Autopilot } from '../src/sim/autopilot.ts';
import { scenarioOf, openShift, OPEN } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';
const [id = 'sfo-rush', seed = '1', minutes = '30'] = process.argv.slice(2), s = id === 'open-shift' ? openShift({ ...OPEN, hour: 'morning' }) : scenarioOf(id);
const w = new World({ ...s, minutes: Infinity, lives: Infinity }, Number(seed)), pilot = new Autopilot(w); let e = 0;
for (let i = 1; w.time < Number(minutes) * 60; i++) {
  w.step(); pilot.step(); if (w.over) { console.log('OVER', w.over); w.keepOn(); }
  for (; e < w.events.length; e++) if (/miss|close|wake|collid|hit|around|broke/i.test(w.events[e]!.text)) console.log((w.events[e]!.at / 60).toFixed(1), w.events[e]!.text);
  if (i % Math.round(300 / STEP) === 0) { const n: Record<string, number> = {}; for (const p of w.planes) n[p.phase] = (n[p.phase] ?? 0) + 1; console.log(`-- ${Math.round(w.time / 60)} min landed ${w.stats.landed} departed ${w.stats.departed} around ${w.stats.goarounds} close ${w.stats.conflicts}`, JSON.stringify(n)); }
}
for (const p of w.planes) if (!['gate', 'parked'].includes(p.phase) && w.time - p.since > 200 && !p.air) console.log(p.id, p.type.id, p.phase, Math.round(w.time - p.since), 's; at', Math.round(p.x), Math.round(p.z), 'by', p.blockedBy, 'stand', p.stand, 'rwy', p.rwy, 'to', p.drive?.nodes.at(-1)?.id);
