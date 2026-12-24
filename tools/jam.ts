// What a pair of planes did just before they stopped for good. AIRPORT=ksfo node --experimental-strip-types tools/jam.ts <seed> <hour> <until> <id> <id>
import { Autopilot } from '../src/sim/autopilot.ts'; import { SCENARIOS } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const [seed, hour, until] = process.argv.slice(2, 5).map(Number), ids = process.argv.slice(5), open = SCENARIOS.find((s) => s.id === 'open-shift')!;
const w = new World({ ...open, start: hour! * 3600, lives: Infinity, asScheduled: true }, seed), a = new Autopilot(w); let n = 0; const was = new Map<string, string>();
while (w.time < until!) { w.step(); a.step(); if (w.over) w.keepOn(); n++;
  for (const id of ids) { const p = w.plane(id); if (!p?.drive) continue; const key = `${p.phase} by ${p.blockedBy} v${p.v > 0.3 ? 1 : 0}`; if (was.get(id) === key) continue; was.set(id, key);
    const d = p.drive; console.log(w.time.toFixed(0), id, p.phase, p.stand, 'at', p.x | 0, p.z | 0, 'v', p.v.toFixed(1), 'by', p.blockedBy, 'held', [...p.held].join(' '), '| next', d.nodes.filter((q) => q.s > d.s - 30).slice(0, 7).map((q) => `${q.id}@${(q.s - d.s) | 0}`).join(' ')); } }
