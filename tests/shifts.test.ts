// Long simulations, in a file of their own so they run beside the others.
import { describe, expect, it } from 'vitest';
import { commandsFor, give } from '../src/commands/commands.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS, type Scenario } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

const scenario = (over: Partial<Scenario> = {}): Scenario => ({ ...SCENARIOS[1]!, ...over });

describe('whole shifts', () => {
  const play = (seed: number, minutes: number, over: Partial<Scenario> = {}) => {
    const w = new World(scenario({ minutes, seed, ...over }), seed), a = new Autopilot(w);
    while (!w.over) { w.step(); a.step(); }
    return w;
  };
  it('same seed, same shift', () => {
    const sum = (w: World) => JSON.stringify([w.score, w.stats, w.planes.map((p) => [p.id, p.x, p.z, p.alt])]);
    expect(sum(play(5, 15))).toBe(sum(play(5, 15)));
  });
  it('every command in every state answers without breaking anything', () => {
    const w = new World(scenario({ minutes: 25, seed: 3 }), 3), a = new Autopilot(w);
    let n = 0;
    while (!w.over && w.time < 1500) {
      w.step(); a.step();
      if (Math.round(w.time / STEP) % 400) continue;
      for (const p of [...w.planes]) for (const c of commandsFor(w, p)) {
        if (w.random.chance(0.9)) continue;
        const pick = c.opens === 'exits' ? w.exits(p)[0]?.id : c.opens === 'routes' ? w.taxiChoices(p).at(-1)?.id : undefined;
        if (!commandsFor(w, p).some((d) => d.id === c.id)) continue;
        give(w, p, c.id, pick); n++;
        for (const v of [p.x, p.z, p.v, p.alt]) expect(Number.isFinite(v)).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(20);
  });
});
