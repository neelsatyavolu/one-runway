// Hours of the real day with nobody but the autopilot: planes that stop for good, crashes and long waits. AIRPORT=ksfo node --experimental-strip-types tools/soak.ts <seed> <start hour> [hours]
import { Autopilot } from '../src/sim/autopilot.ts'; import { SCENARIOS } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const [seed, hour, hours] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 8), Number(process.argv[4] ?? 2)], open = SCENARIOS.find((s) => s.id === 'open-shift')!;
const w = new World({ ...open, start: hour * 3600, lives: Infinity, asScheduled: true }, seed), a = new Autopilot(w), still = new Map<string, number>(), worst: [number, string][] = []; let crashes = 0;
const MOVING = new Set(['push', 'ready', 'taxiOut', 'taxiIn', 'crossing', 'holding', 'entering', 'lined', 'rollout']);
while (w.time < hours * 3600) { w.step(); a.step(); if (w.over) { if (w.over === 'crash') { crashes++; console.log('crash', w.time | 0, w.crash?.planes); } w.keepOn(); }
  for (const p of w.planes) { if (MOVING.has(p.phase) && p.v < 0.3) { const t = (still.get(p.id) ?? 0) + 0.05; still.set(p.id, t); if (Math.abs(t - 600) < 0.03) worst.push([w.time | 0, `${p.id} ${p.type.id} ${p.phase} ${p.stand} blocked by ${p.blockedBy ?? '-'} at ${p.x | 0},${p.z | 0}`]); } else still.delete(p.id); } }
const kinds = new Map<string, number>(); for (const e of w.events) if (e.kind === 'conflict' || e.kind === 'goaround') { const k = `${e.kind}: ${e.text.replace(/[A-Z]{3}\d+/g, '#').replace(/[\d,]+/g, 'n')}`; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
const s = w.stats; console.log(`seed ${seed} from ${hour}:00 for ${hours} h: landed ${s.landed} departed ${s.departed} around ${s.goarounds} conflicts ${s.conflicts} crashes ${crashes} still over 10 min ${worst.length}`); for (const x of worst.slice(0, 6)) console.log('  ', ...x);
for (const [k, n] of [...kinds].sort((x, y) => y[1] - x[1]).slice(0, 6)) console.log('  ', n, k);
