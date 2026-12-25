// Going on after a crash.
import { describe as group, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { scenarioOf } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

const play = (w: World, seconds: number, each: () => void = () => {}) => { const a = new Autopilot(w), end = w.time + seconds; while (w.time < end && !w.over) { w.step(); each(); a.step(); } };

group('playing on', () => {
  it('goes on after a crash, by the timetable, without the wreck', () => {
    const w = new World({ ...scenarioOf('bay-breeze'), seed: 3 }); play(w, 300, () => {}); const [a, b] = w.planes.filter((p) => p.phase === 'gate');
    w.crash = { x: 0, z: 0, planes: [a!.id, b!.id] }; w.over = 'crash'; w.keepOn();
    expect(w.over).toBeNull(); expect(w.plane(a!.id)).toBeUndefined(); expect(w.scenario.minutes).toBe(Infinity);
    const before = w.stats.landed + w.stats.departed; const pilot = new Autopilot(w); for (let i = 0; i < 2400 / STEP; i++) { w.step(); pilot.step(); } expect(w.stats.landed + w.stats.departed - before).toBeGreaterThan(18);
  }, 30000);
});
