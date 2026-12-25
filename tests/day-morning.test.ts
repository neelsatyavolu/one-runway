// A long simulation, in a file of its own so it runs beside the others.
import { describe as group, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, openShift } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';

group('playing on', () => {
  it('starts in the morning and keeps landing and leaving, hour after hour', () => {
    const w = new World(openShift(OPEN), 2), pilot = new Autopilot(w); expect(w.clock).toBe(6.5 * 3600); expect(w.scenario.minutes).toBe(Infinity); expect(w.scenario.lives).toBeUndefined();
    for (let h = 1; h <= 7; h++) { const { landed, departed } = w.stats; while (w.time < h * 3600) { w.step(); pilot.step(); if (w.over) w.keepOn(); } expect(w.stats.landed - landed, `landings, hour ${h}`).toBeGreaterThan(9); expect(w.stats.departed - departed, `takeoffs, hour ${h}`).toBeGreaterThan(9); }
  }, 90000);
});
