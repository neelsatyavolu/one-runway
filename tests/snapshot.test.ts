// A shift that was put away and taken out again goes on exactly as it would have.
import { expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { openShift, OPEN } from '../src/sim/scenario.ts';
import { restore, snapshot } from '../src/sim/snapshot.ts';
import { World } from '../src/sim/world.ts';

const state = (w: World) => JSON.stringify([w.time, w.score, w.stats, w.events.length, w.planes.map((p) => [p.id, p.phase, p.stand, p.x, p.z, p.alt, p.h, p.v, [...p.held], p.blockedBy])]);
const run = (w: World, seconds: number) => { const a = new Autopilot(w), until = w.time + seconds; while (w.time < until && !w.over) { w.step(); a.step(); } };

it('goes on step for step as the shift it was taken from', () => {
  const w = new World({ ...openShift(OPEN), start: 9 * 3600, lives: Infinity }, 11); run(w, 900);
  const kept = structuredClone(snapshot(w)), again = restore(kept)!;
  expect(state(again)).toBe(state(w)); expect(w.planes.some((p) => p.drive)).toBe(true);
  run(w, 600); run(again, 600);
  expect(state(again)).toBe(state(w)); expect(w.stats.departed).toBeGreaterThan(2);
  expect(restore({ ...kept, map: 'elsewhere' })).toBeNull();
}, 60000);
