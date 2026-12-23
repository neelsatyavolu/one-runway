// node --experimental-strip-types tools/trace.ts <seed> <callsign> [until] : one plane, every 30 s, and who holds the first thing it needs
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';
const seed = Number(process.argv[2]), id = process.argv[3]!, until = Number(process.argv[4] ?? 3600), w = new World({ ...SCENARIOS[seed % SCENARIOS.length]!, minutes: 60, curfew: null, seed, lives: Infinity }, seed), a = new Autopilot(w); let next = 0, was = '';
while (w.time < until && !w.over) {
  w.step(); a.step(); const p = w.plane(id); if (!p || w.time < next) continue; next = w.time + 30;
  const c = w.claims().find((q) => q.id === id), need = c?.ahead.find((b) => w.blocks.blocker(b, id) || w.kept(b, id)), by = need ? w.blocks.blocker(need, id) ?? w.kept(need, id) : null, q = by ? w.plane(by) : null;
  const line = `${p.phase} ${p.x | 0},${p.z | 0} by ${p.blockedBy} | ${need ?? '-'} held by ${by ?? '-'} ${q ? `${q.phase} ${q.x | 0},${q.z | 0} (by ${q.blockedBy})` : ''}`;
  if (line !== was) console.log(w.time | 0, line); was = line;
}
