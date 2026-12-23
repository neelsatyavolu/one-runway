import { expect, it } from 'vitest';
import { COURSES, curve } from '../src/render/sailing.ts';
import { seated } from '../src/render/buildings.ts';

it('sets buildings and trees down on the land that is drawn', () => {
  const t = seated({ buildings: [{ p: [0, 0, 10, 0, 10, 10, 0, 10], h: 5, y: 34, c: [0, 0, 0], k: 0 }], trees: [4, 30, 6], piers: [] }, (x, z) => x + z);
  expect(t.buildings[0]!.y).toBe(10); expect(t.buildings[0]!.h).toBe(5); expect(t.trees).toEqual([4, 10, 6]);
});

it('keeps every boat on its course, never jumping, and off the airport', () => {
  for (const c of COURSES) {
    const k = curve(c.at), n = 200; let last = k.getPointAt(0);
    for (let i = 1; i <= n; i++) { const p = k.getPointAt(i / n); expect(p.distanceTo(last)).toBeLessThan((k.getLength() / n) * 1.3); expect(p.z).toBeGreaterThan(800); last = p; }
    expect(last.distanceTo(k.getPointAt(0))).toBeLessThan(1);
  }
});
