// Seconds from the takeoff clearance, lined up, to leaving the ground, by type. node --experimental-strip-types tools/rolls.ts [seeds]
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';

const got = new Map<string, number[]>();
for (const s of SCENARIOS) for (let seed = 1; seed <= Number(process.argv[2] ?? 3); seed++) {
  const w = new World({ ...s, minutes: 30, lives: Infinity }, seed), a = new Autopilot(w), go = new Map<string, number>(), was = new Map<string, string>();
  while (!w.over) {
    w.step(); a.step();
    for (const p of w.planes) {
      if (!p.arrival && p.takeoff && (p.phase === 'lined' || p.phase === 'roll') && !go.has(p.id)) go.set(p.id, w.time);
      if (was.get(p.id) === 'roll' && p.phase === 'climb') { const k = `${p.type.wake} ${p.type.icao}`; got.set(k, [...(got.get(k) ?? []), w.time - go.get(p.id)!]); }
      was.set(p.id, p.phase);
    }
  }
}
for (const [k, v] of [...got].sort()) console.log(k.padEnd(12), 'n', v.length, 'mean', Math.round(v.reduce((x, y) => x + y) / v.length), 'most', Math.round(Math.max(...v)));
