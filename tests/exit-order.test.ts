// First off the runway goes first, also when it had to stop in the exit before it held any ground there.
import { expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';

it('does not give the exit to the plane that lands behind', () => {
  const w = new World(SCENARIOS.find((s) => !s.assist)!, 3), pilot = new Autopilot(w);
  let first = w.planes.find((p) => p.phase === 'rollout' && p.v < 15);
  while (!first && !w.over) { w.step(); pilot.step(); first = w.planes.find((p) => p.phase === 'rollout' && p.v < 15); }
  const exit = `n:H:${first!.exit}`;
  w.blocks.releaseAll(first!.id); first!.held.clear();
  const behind = { ...first!, id: 'NEXT1', held: new Set<string>(), touchdown: w.time, phase: 'rollout' as const }; w.planes.push(behind);
  first!.phase = 'taxiIn';
  expect(w.kept(exit, first!.id)).toBeUndefined();
  expect(w.kept(exit, behind.id)).toBe(first!.id);
});
