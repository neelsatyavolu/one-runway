// Seeds of a shift by how many long flights really get away in it, with the plain controller's score. AIRPORT=ksfo node --experimental-strip-types tools/hauls.ts <shift> [seeds]
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { Game } from '../src/game.ts';

const s = SCENARIOS.find((q) => q.id === process.argv[2])!, rows: { seed: number; any: number; out: number; landed: number; long: number; first: number; score: number; around: number; conflicts: number }[] = [];
for (let seed = 1; seed <= Number(process.argv[3] ?? 40); seed++) {
  const w = new Game(s, false, seed).world, a = new Autopilot(w), gone = new Map<string, number>(); let any = 0; // as a player gets it, after the handover
  while (!w.over) { w.step(); a.step(); for (const p of w.planes) if (p.phase === 'roll') any ||= Math.round(w.time - w.opened); for (const p of w.planes) if (p.phase === 'roll' && w.mustUse(p) && !gone.has(p.id)) gone.set(p.id, Math.round(w.time - w.opened)); }
  rows.push({ seed, any, out: w.stats.departed, landed: w.stats.landed, long: gone.size, first: Math.min(9999, ...gone.values()), score: Math.round(w.score), around: w.stats.goarounds, conflicts: w.stats.conflicts });
}
console.log(s.id, 'mean long', (rows.reduce((n, r) => n + r.long, 0) / rows.length).toFixed(1)); for (const r of rows.sort((x, y) => y.long - x.long || y.score - x.score).slice(0, 8)) console.log(JSON.stringify(r));
