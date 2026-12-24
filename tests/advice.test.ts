// Long simulations, in a file of their own so they run beside the others.
import { describe as group, expect, it } from 'vitest';
import { give } from '../src/commands/commands.ts';
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { advised, fitNow } from '../src/sim/forecast.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';

group('what the card advises', () => {
  it.each([1, 3, 5])('is safe to follow by someone who looks every %i s', (every) => {
    const blamed: string[] = [];
    for (const s of SCENARIOS.slice(1, 5)) {
      const g = new Game(s, false), w = g.world, a = new Autopilot(w), told = new Set<string>(); let at = 0;
      while (!w.over) {
        w.step();
        const hold = w.planes.filter((p) => ['holding', 'lined', 'entering'].includes(p.phase)), was = hold.map((p) => p.phase);
        for (const p of hold) p.phase = 'gate'; // the plain controller leaves these to the card
        a.step(); hold.forEach((p, i) => { p.phase = was[i]!; });
        if (w.time - at < every) continue; at = w.time;
        for (const p of hold.filter((q) => !q.takeoff).sort((x, y) => x.since - y.since)) {
          const order = advised(fitNow(w, p));
          if (order) { give(w, p, order); told.add(p.id); break; }
        }
      }
      blamed.push(...w.events.filter((e) => e.points <= -80 && [...told].some((id) => e.text.includes(id))).map((e) => `${s.id} ${e.text}`));
    }
    expect(blamed).toEqual([]);
  }, 60_000);
});
