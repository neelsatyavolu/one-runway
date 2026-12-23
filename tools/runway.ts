// Planes that sit on the runway for too long, and what they wait for. node --experimental-strip-types tools/runway.ts [seeds] [minutes] [longest s]
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
const seeds = Number(process.argv[2] ?? 10), minutes = Number(process.argv[3] ?? 40), most = Number(process.argv[4] ?? 150); let n = 0, hours = 0;
for (const s of SCENARIOS) for (let k = 0; k < seeds; k++) {
  const seed = k ? k * 17 : s.seed, g = new Game({ ...s, minutes, lives: Infinity }, false, seed), a = new Autopilot(g.world), w = g.world, said = new Set<unknown>();
  while (!w.over && w.time < minutes * 60) { w.step(); a.step();
    for (const u of w.uses) { if (u.to !== null && u.to !== undefined || w.time - u.from < most || said.has(u)) continue; said.add(u); n++;
      const p = w.planes.find((q) => q.id === (u as { id?: string; plane?: string }).id || q.id === (u as { plane?: string }).plane), c = p && w.claims().find((q) => q.id === p.id), need = c?.ahead.find((b) => w.blocks.blocker(b, p!.id) || w.kept(b, p!.id)), by = need ? w.blocks.blocker(need, p!.id) ?? w.kept(need, p!.id) : null, q = by ? w.plane(by) : null;
      console.log(`${s.id}/${seed} ${u.kind} ${JSON.stringify(u)} t=${w.time | 0} ${p ? `${p.type.icao} ${p.phase} v${p.v.toFixed(1)} ${p.x | 0},${p.z | 0} by ${p.blockedBy}` : ''} | ${need ?? '-'} ${by ?? ''} ${q ? `${q.phase} v${q.v.toFixed(1)} ${q.x | 0},${q.z | 0} (by ${q.blockedBy})` : ''}`); } }
  hours += w.time / 3600;
}
console.log(n, 'long stays in', hours.toFixed(0), 'hours');
