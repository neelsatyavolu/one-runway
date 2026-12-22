// node --experimental-strip-types tools/why.ts <seed> <time> : who is waiting for whom at one moment of a soak shift
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';
const [seed = 1, t = 1000] = process.argv.slice(2).map(Number), w = new World({ ...SCENARIOS[seed % SCENARIOS.length]!, minutes: 60, curfew: null, seed }, seed), a = new Autopilot(w);
while (w.time < t && !w.over) { w.step(); a.step(); }
for (const p of w.planes) if (!['gate', 'parked', 'climb'].includes(p.phase)) console.log(p.id, p.type.id, p.arrival ? 'in' : 'out', p.phase, `${p.x | 0},${p.z | 0}`, `gate ${p.stand}`, `for ${(w.time - p.since) | 0}s`, 'routed', p.routed, 'by', p.blockedBy, 'needs', p.drive ? w.claims().find((c) => c.id === p.id)?.ahead.slice(0, 5).join(' ') : '', 'holds', [...p.held].join(' ').slice(0, 130));
console.log('--- owners in the way');
for (const c of w.claims()) { const p = w.plane(c.id)!; if (w.time - p.since < 300) continue; for (const b of c.ahead) { const by = w.blocks.blocker(b, c.id), k = w.kept(b, c.id); if (by || k) console.log(c.id, b, 'owner', by, by && w.plane(by)?.phase, by && w.plane(by)?.stand, 'kept', k); } }
