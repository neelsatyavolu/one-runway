// Finds rings of planes that wait for each other, in every shift played on for two hours. node --experimental-strip-types tools/ring.ts <first seed> <seeds> [shift]
import { Autopilot } from '../src/sim/autopilot.ts'; import { SCENARIOS } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const [first, n] = process.argv.slice(2, 4).map(Number), only = process.argv[4];
for (const s of SCENARIOS) if (!only || s.id === only) for (let seed = first!; seed < first! + n!; seed++) {
  const w = new World({ ...s, minutes: 120, curfew: null, lives: Infinity }, seed), a = new Autopilot(w), since = new Map<string, number>(), out: string[] = []; let worst = 0;
  while (!w.over) { w.step(); a.step(); if (Math.round(w.time * 20) % 200) continue; const now = new Set<string>();
    for (const p of w.planes) { const ring = [p.id]; let q = p.blockedBy ? w.plane(p.blockedBy) : undefined; while (q && !ring.includes(q.id) && ring.length < 20) { ring.push(q.id); q = q.blockedBy ? w.plane(q.blockedBy) : undefined; } if (q?.id === p.id && p.v < 0.1) now.add([...ring].sort().join('>')); }
    for (const k of since.keys()) if (!now.has(k)) since.delete(k);
    for (const k of now) { if (!since.has(k)) since.set(k, w.time); const d = w.time - since.get(k)!; worst = Math.max(worst, d); if (d >= 120 && d < 130) out.push(`${k} from ${since.get(k)! | 0}: ${k.split('>').map((i) => { const p = w.plane(i)!; return `${i} ${p.type.id} ${p.phase} ${p.stand} ${p.x | 0},${p.z | 0}`; }).join('; ')}`); } }
  console.log(s.id, seed, 'landed', w.stats.landed, 'departed', w.stats.departed, 'longest ring', worst | 0); for (const o of out) console.log('  !', o);
}
