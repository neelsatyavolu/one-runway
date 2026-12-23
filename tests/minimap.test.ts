import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { World } from '../src/sim/world.ts';
import { scenarioOf } from '../src/sim/scenario.ts';
import { airportFrame, skyFrame, toGround, toMap, wayAhead } from '../src/ui/minimap.ts';

describe('minimaps', () => {
  it('keep every arrival and its way in on the approach map, and every taxi way on the airport map', () => {
    for (const end of ['27', '09'] as const) {
      const w = new World({ ...scenarioOf('bay-breeze'), runway: end }), a = new Autopilot(w), sky = skyFrame(340, end), field = airportFrame(340); let ways = 0;
      for (let i = 0; i < 12000; i++) {
        w.step(); a.step(); if (i % 100) continue;
        for (const p of w.planes) { const air = p.alt > 1, f = air ? sky : field; for (const [x, z] of wayAhead(p)) { ways++; const [u, v] = toMap(f, x, z); expect(u).toBeGreaterThan(0); expect(u).toBeLessThan(f.w); expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(f.h); } }
      }
      expect(ways).toBeGreaterThan(1000);
    }
  });
  it('give the ground back where it is', () => { const f = airportFrame(340), at = toGround(f, ...toMap(f, 1500, 240)); expect(at[0]).toBeCloseTo(1500); expect(at[1]).toBeCloseTo(240); });
});
