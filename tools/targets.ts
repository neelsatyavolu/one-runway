// What the plain controller scores in each shift as the player gets it. Score targets sit a little above its average.
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { STEP } from '../src/sim/world.ts';
const only = process.argv[2];
for (const s of SCENARIOS.filter((x) => !only || x.id === only)) {
  const r: number[] = []; let moves = 0, own = 0;
  for (let k = 0; k < 24; k++) { const g = new Game({ ...s, minutes: Math.min(s.minutes, 20) }, false, k ? k * 13 : s.seed), a = new Autopilot(g.world); while (!g.world.over) { g.world.step(); a.step(); } void STEP; r.push(g.world.score); if (!k) own = g.world.score; moves += g.world.stats.landed + g.world.stats.departed; }
  r.sort((a, b) => a - b); console.log(s.id, 'own seed', own, 'low', r[2], 'middle', r[12], 'high', r[21], 'moves', (moves / 24).toFixed(1), 'target now', s.target);
}
