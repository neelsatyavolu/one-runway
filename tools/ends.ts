// Which runway each type leaves from, and any long flight that got the wrong one. AIRPORT=ksfo node --experimental-strip-types tools/ends.ts [seeds]
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';

for (const s of SCENARIOS) {
  const count: Record<string, Record<string, number>> = {}; let wrong = 0, ready = 0;
  for (let seed = 1; seed <= Number(process.argv[2] ?? 2); seed++) {
    const w = new World({ ...s, minutes: 30, lives: Infinity }, seed), a = new Autopilot(w), was = new Map<string, string>();
    while (!w.over) {
      w.step(); a.step();
      for (const p of w.planes) {
        const must = w.mustUse(p), before = was.get(p.id); was.set(p.id, p.phase); if (before === p.phase) continue;
        if (p.phase === 'ready' && must) ready++;
        if (before === 'lined' && p.phase === 'roll') { const kind = must ? 'long haul' : p.type.wake === 'heavy' ? 'other heavy' : 'the rest'; (count[p.rwy] ??= {})[kind] = (count[p.rwy]![kind] ?? 0) + 1; if (must && must !== p.rwy) wrong++; }
      }
    }
  }
  console.log(s.id, JSON.stringify(count), 'long hauls ready', ready, 'wrong', wrong);
}
