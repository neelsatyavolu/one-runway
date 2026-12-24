// Mornings that once locked San Francisco's ramps for good, played again on the real timetable.
import { beforeAll, describe as group, expect, it } from 'vitest';

process.env.AIRPORT = 'ksfo';
const load = async () => ({ ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/scenario.ts')) });
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);

group('nobody stands still for good', () => {
  it.each([[1, 7, 2100], [5, 6, 4600], [2, 11, 3600]])('day %i from %i:00', (seed, hour, until) => {
    const open = m.SCENARIOS.find((s) => s.id === 'open-shift')!, w = new m.World({ ...open, start: hour * 3600, lives: Infinity, asScheduled: true }, seed), a = new m.Autopilot(w);
    const still = new Map<string, number>(), stuck = new Set<string>(), across = new Set<string>(), high = new Set<string>(); let joined = 0;
    while (w.time < until) {
      w.step(); a.step(); if (w.over) w.keepOn();
      for (const p of w.planes) {
        const rest = p.drive && p.v < 0.1 ? (still.get(p.id) ?? 0) + m.STEP : 0; still.set(p.id, rest);
        const facing = p.blockedBy ? w.plane(p.blockedBy)?.blockedBy === p.id : false;
        if (facing && rest > 240) stuck.add(p.id); // each waits for the other
        if (p.phase === 'crossing' && w.onRunway(p, w.crossingLine(p)!) && rest > 25 && !p.drive!.brakeFor && w.plane(p.blockedBy ?? '')?.phase === 'final') across.add(p.id); // left standing on the runway for a plane still in the air
        if (p.phase === 'pattern' && p.v > 100 && !high.has(p.id)) { high.add(p.id); joined++; expect(w.planes.every((q) => q === p || q.alt < 100 || Math.hypot(q.x - p.x, q.z - p.z) > 2500), `${p.id} joined on top of another`).toBe(true); }
      }
    }
    expect([...stuck]).toEqual([]); expect([...across]).toEqual([]); expect(joined).toBeGreaterThan(8);
  }, 60000);
});
