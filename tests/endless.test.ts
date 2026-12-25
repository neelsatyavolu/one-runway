// An open shift without the timetable has as much to do in its fifth hour as in its first.
import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, openShift } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';

describe('an open shift goes on', () => {
  for (const traffic of ['steady', 'rush'] as const) it(`with ${traffic} traffic`, () => {
    const w = new World({ ...openShift({ ...OPEN, traffic }), lives: Infinity }, 5), pilot = new Autopilot(w), hours: number[] = [];
    for (let h = 1, before = 0; h <= 5; h++) { while (w.time < h * 3600 && !w.over) { w.step(); pilot.step(); } hours.push(w.stats.landed - before); before = w.stats.landed; }
    expect(w.over).toBeNull();
    expect(w.planes.filter((p) => p.phase === 'gate' && p.due < 1e8).length).toBeLessThan(5); // nor does the list fill with planes that cannot leave yet
    expect(Math.min(...hours), hours.join(' ')).toBeGreaterThan(12);
  }, 60000);
});
