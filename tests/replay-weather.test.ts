import { expect, it } from 'vitest';
import type { Game } from '../src/game.ts';
import { Recorder, Replay } from '../src/replay.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';
import { Watch } from '../src/sim/storm.ts';

it('shows the weather there was, not the weather at the end', () => {
  const w = new World(SCENARIOS[0]!, 3), tape = new Recorder(); w.sky = { ...w.sky, rain: 0.9 }; w.wet = 1;
  for (let i = 0; i < 400; i++) { w.step(); if (i === 200) { w.sky = { ...w.sky, rain: 0 }; } if (i > 200) w.wet = 0; tape.take(w); }
  const r = new Replay({ world: w } as Game, tape, 2); expect(r.world.sky.rain).toBeCloseTo(0.9); expect(r.world.wet).toBeGreaterThan(0.5);
  r.at = 15; r.tick(0); expect(r.world.sky.rain).toBe(0); expect(r.world.wet).toBe(0);
});
it('starts afresh after a jump in the clock', () => {
  const world = { clock: 100, skySeed: 1, sky: { rain: 0 } } as unknown as World & { clock: number }, watch = new Watch(), to = (t: number) => { (world as { clock: number }).clock = t; watch.look(world); return watch.jumped; };
  expect(to(100)).toBe(true); expect(to(100.1)).toBe(false); expect(to(100.1)).toBe(false); expect(to(90)).toBe(true); expect(to(90.1)).toBe(false); expect(to(110)).toBe(true);
});
