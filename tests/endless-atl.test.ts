// Atlanta at its busiest, for hours: once two planes in one exit locked it up for good.
import { expect, it } from 'vitest';

process.env.AIRPORT = 'katl';

it('keeps moving through a long rush', async () => {
  const [{ Autopilot }, { OPEN, openShift }, { World }] = await Promise.all([import('../src/sim/autopilot.ts'), import('../src/sim/scenario.ts'), import('../src/sim/world.ts')]);
  const w = new World({ ...openShift({ ...OPEN, traffic: 'rush' }), lives: Infinity }, 7), pilot = new Autopilot(w);
  const moves = () => w.stats.landed + w.stats.departed; let before = 0, slowest = Infinity;
  for (let t = 1200; t <= 9600; t += 1200) { while (w.time < t && !w.over) { w.step(); pilot.step(); } slowest = Math.min(slowest, moves() - before); before = moves(); }
  expect(w.over).toBeNull(); expect(slowest).toBeGreaterThan(8);
}, 60000);
