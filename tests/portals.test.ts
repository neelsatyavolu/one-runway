import { expect, it } from 'vitest';
import { portals } from '../src/render/portals.ts';
const box = [[0, 0], [100, 0], [100, 60], [0, 60]] as const, road = (p: number[], n = 2) => ({ p, n, one: true, v: 12 });
it('opens the wall where a road goes in and where it comes out, and nowhere else', () => {
  const through = portals([road([-80, 30, 0, 180, 30, 0])], box); expect(through).toHaveLength(2); expect(through.map((p) => Math.round(p.x)).sort((a, b) => a - b)).toEqual([0, 100]); for (const p of through) { expect(p.z).toBeCloseTo(30, 0); expect(p.wide).toBeGreaterThan(7); expect(p.wide).toBeLessThan(12); }
  expect(portals([road([-80, 30, 7, 180, 30, 7])], box)).toHaveLength(0); expect(portals([road([-80, 90, 0, 180, 90, 0])], box)).toHaveLength(0);
});
it('joins openings that would overlap', () => { expect(portals([road([-80, 28, 0, 180, 28, 0]), road([-80, 35, 0, 180, 35, 0])], box)).toHaveLength(2); });
