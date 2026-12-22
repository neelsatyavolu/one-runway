// Which traffic seed suits a shift: score, movements and trouble with the plain controller. Usage: seeds.ts <shift> [count]
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { scenarioOf } from '../src/sim/scenario.ts';
const id = process.argv[2] ?? 'first-light', out = [];
for (let seed = 1; seed <= Number(process.argv[3] ?? 40); seed++) {
  const g = new Game(scenarioOf(id), false, seed), w = g.world, a = new Autopilot(w); let first = Infinity;
  while (!w.over) { w.step(); a.step(); if (w.events.length) first = Math.min(first, w.time - w.opened); }
  out.push({ seed, score: w.score, landed: w.stats.landed, departed: w.stats.departed, around: w.stats.goarounds, conflicts: w.stats.conflicts, delays: w.stats.delays, first: Math.round(first), over: w.over });
}
out.sort((a, b) => b.landed + b.departed - a.landed - a.departed || b.score - a.score);
console.log(id); for (const o of out.slice(0, 7)) console.log(JSON.stringify(o));
