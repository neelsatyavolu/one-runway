// Long simulations, in a file of their own so they run beside the others.
import { describe as group, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, openShift, scenarioOf } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

const play = (w: World, seconds: number, each: () => void = () => {}) => { const a = new Autopilot(w), end = w.time + seconds; while (w.time < end && !w.over) { w.step(); each(); a.step(); } };

group('playing on', () => {
  it('goes on after a crash, by the timetable, without the wreck', () => {
    const w = new World({ ...scenarioOf('bay-breeze'), seed: 3 }); play(w, 300, () => {}); const [a, b] = w.planes.filter((p) => p.phase === 'gate');
    w.crash = { x: 0, z: 0, planes: [a!.id, b!.id] }; w.over = 'crash'; w.keepOn();
    expect(w.over).toBeNull(); expect(w.plane(a!.id)).toBeUndefined(); expect(w.scenario.minutes).toBe(Infinity);
    const before = w.stats.landed + w.stats.departed; const pilot = new Autopilot(w); for (let i = 0; i < 2400 / STEP; i++) { w.step(); pilot.step(); } expect(w.stats.landed + w.stats.departed - before).toBeGreaterThan(18);
  }, 30000);
  it('starts in the morning and keeps landing and leaving, hour after hour', () => {
    const w = new World(openShift(OPEN), 2), pilot = new Autopilot(w); expect(w.clock).toBe(6.5 * 3600); expect(w.scenario.minutes).toBe(Infinity); expect(w.scenario.lives).toBeUndefined();
    for (let h = 1; h <= 7; h++) { const { landed, departed } = w.stats; while (w.time < h * 3600) { w.step(); pilot.step(); if (w.over) w.keepOn(); } expect(w.stats.landed - landed, `landings, hour ${h}`).toBeGreaterThan(9); expect(w.stats.departed - departed, `takeoffs, hour ${h}`).toBeGreaterThan(9); }
  }, 90000);
  it('never runs dry: a real day goes quiet at night and fills up again in the morning', () => {
    const w = new World(openShift({ ...OPEN, hour: 'night' }), 2), pilot = new Autopilot(w); const by: number[] = []; let last = 0, quiet = 0;
    for (let i = 1; i <= 12 * 3600 / STEP; i++) { w.step(); if (!w.quiet) pilot.step(); else quiet += STEP; if (w.over) w.keepOn(); if (i % (3600 / STEP) === 0) { const n = w.stats.landed + w.stats.departed; by.push(n - last); last = n; } }
    expect(by[0]).toBeGreaterThan(30); expect(by[7]).toBeLessThan(6); expect(by[11]).toBeGreaterThan(20); expect(quiet).toBeGreaterThan(2.5 * 3600);
  }, 90000);
});
