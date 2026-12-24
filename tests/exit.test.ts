// A plane that has stopped just off San Francisco's runway, and the next one down turning into the same exit.
import { beforeAll, describe as group, expect, it } from 'vitest';

process.env.AIRPORT = 'ksfo';
const load = async () => ({ ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/scenario.ts')) });
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);

group('a runway exit', () => {
  it('is entered with an eye on whoever has stopped in it', () => {
    const w = new m.World({ ...m.SCENARIOS.find((s) => s.id === 'open-shift')!, start: 9 * 3600, lives: Infinity, asScheduled: true }, 4), a = new m.Autopilot(w);
    let first: string | null = null, second: string | null = null, off = 0; const through = new Set<string>();
    while (w.time < 1500 && !(off && w.time > off + 120)) {
      w.step(); a.step(); if (w.over && !w.crash) w.keepOn(); if (w.crash) break;
      const down = w.planes.filter((p) => p.phase === 'rollout' && p.rwy === '28R' && p.v > 45);
      first ??= down[0]?.id ?? null; if (first && !second) second = down.find((p) => p.id !== first)?.id ?? null;
      for (const p of down) if ((p.id === first || p.id === second) && p.exit !== 'T') { w.takeExit(p, 'T'); w.buildRollout(p); }
      if (off) for (const p of w.planes) if (p.x < 1380) through.add(p.id); // well past the exit, wherever it goes next
      const one = first ? w.plane(first) : undefined, two = second ? w.plane(second) : undefined;
      if (one && !off && !w.blocks.blocker('n:H:T', 'GHOST')) w.blocks.take('n:H:T', 'GHOST'); // somebody further in keeps the junction: the first one stops with its tail just clear of the runway
      if (one && two && two.v < 0.1 && !off) { off = w.time; w.blocks.release('n:H:T', 'GHOST'); } // the way is free again: the first one goes first
    }
    expect(second).not.toBeNull(); expect(w.crash).toBeNull(); expect(off).toBeGreaterThan(0);
    for (const id of [first!, second!]) expect(through.has(id), `${id} is still in the exit`).toBe(true);
  }, 60000);
});
