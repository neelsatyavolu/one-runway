// Do planes ever touch on the taxiways and ramps, where the game itself does not look? node --experimental-strip-types tools/touch.ts [seeds] [minutes]
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { touching } from '../src/sim/contact.ts';
const seeds = Number(process.argv[2] ?? 8), minutes = Number(process.argv[3] ?? 25); let hours = 0; const found = new Map<string, string>();
for (const s of SCENARIOS) for (let k = 0; k < seeds; k++) {
  const g = new Game({ ...s, minutes }, false, k ? k * 17 : s.seed), a = new Autopilot(g.world); let n = 0;
  while (!g.world.over) { g.world.step(); a.step(); if (++n % 20) continue; const w = g.world, down = w.planes.filter((p) => p.alt < 2);
    for (let i = 0; i < down.length; i++) for (let j = i + 1; j < down.length; j++) { const p = down[i]!, q = down[j]!; if (Math.hypot(p.x - q.x, p.z - q.z) > 90 || !touching(p, q)) continue; const key = `${s.id}/${k ? k * 17 : s.seed} ${p.id}+${q.id}`; if (!found.has(key)) found.set(key, `t=${w.time.toFixed(0)} ${p.type.icao} ${p.phase} v${p.v.toFixed(1)} ${p.stand} | ${q.type.icao} ${q.phase} v${q.v.toFixed(1)} ${q.stand} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`); } }
  hours += g.world.time / 3600;
}
for (const [k, v] of found) console.log(k, v); console.log(`${found.size} contacts in ${hours.toFixed(0)} hours`);
