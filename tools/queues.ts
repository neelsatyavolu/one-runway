// node --experimental-strip-types tools/queues.ts [seed] [hours]: on the real timetable, hour by hour: movements, planes waiting, minutes from the gate to the air and from the runway to the gate, and what taxiing planes stand still for.
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, openShift } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';
const [seed = 1, hours = 16] = process.argv.slice(2).map(Number), w = new World({ ...openShift({ ...OPEN, hour: 'morning' }), seed, lives: Infinity }, seed), pilot = new Autopilot(w);
interface Row { out: number[]; in: number[]; line: number; still: Map<string, number>; n: number; landed: number; departed: number; around: number; conflicts: number }
const fresh = (): Row => ({ out: [], in: [], line: 0, still: new Map(), n: 0, landed: w.stats.landed, departed: w.stats.departed, around: w.stats.goarounds, conflicts: w.stats.conflicts });
let row = fresh(), hour = Math.floor(w.clock / 3600); const began = new Map<string, number>(), done = new Set<string>(), mean = (a: number[]) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length / 60).toFixed(1) : '-'), top = (a: number[]) => (a.length ? (Math.max(...a) / 60).toFixed(0) : '-');
for (let i = 0; w.time < hours * 3600 && !w.over; i++) {
  w.step(); pilot.step(); if (i % Math.round(5 / STEP)) continue;
  row.n++; row.line += w.planes.filter((p) => p.phase === 'holding' || p.phase === 'taxiOut' && p.v < 0.3).length;
  for (const p of w.planes) {
    const id = `${p.id} ${p.born}`, k = id + p.phase; if (p.phase === 'push' && !began.has(id)) began.set(id, w.time); if (p.phase === 'taxiIn' && !began.has(id)) began.set(id, w.time);
    if ((p.phase === 'climb' || p.phase === 'parked') && began.has(id) && !done.has(k)) { done.add(k); (p.phase === 'climb' ? row.out : row.in).push(w.time - began.get(id)!); began.delete(id); }
    if (['taxiIn', 'taxiOut'].includes(p.phase) && p.v < 0.3) { const why = p.blockedBy ? `${p.phase} behind ${w.plane(p.blockedBy)?.phase}` : `${p.phase} free`; row.still.set(why, (row.still.get(why) ?? 0) + 5); }
  }
  const h = Math.floor(w.clock / 3600); if (h !== hour) {
    const s = w.stats; console.log(`${String(hour % 24).padStart(2)}h landed ${s.landed - row.landed} departed ${s.departed - row.departed} around ${s.goarounds - row.around} close ${s.conflicts - row.conflicts} | waiting ${(row.line / row.n).toFixed(1)} | out ${mean(row.out)} (max ${top(row.out)}) in ${mean(row.in)} (max ${top(row.in)}) min | still: ${[...row.still].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${(v / 60).toFixed(0)}m`).join(', ')}`);
    row = fresh(); hour = h; }
}
