// A long simulation, in a file of its own so it runs beside the others.
import { describe as group, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, openShift } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

group('playing on', () => {
  it('never runs dry: a real day goes quiet at night and fills up again in the morning', () => {
    const w = new World(openShift({ ...OPEN, hour: 'night' }), 2), pilot = new Autopilot(w); const by: number[] = []; let last = 0, quiet = 0;
    for (let i = 1; i <= 12 * 3600 / STEP; i++) { w.step(); if (!w.quiet) pilot.step(); else quiet += STEP; if (w.over) w.keepOn(); if (i % (3600 / STEP) === 0) { const n = w.stats.landed + w.stats.departed; by.push(n - last); last = n; } }
    expect(by[0]).toBeGreaterThan(30); expect(by[7]).toBeLessThan(6); expect(by[11]).toBeGreaterThan(20); expect(quiet).toBeGreaterThan(2.5 * 3600);
  }, 90000);
});
