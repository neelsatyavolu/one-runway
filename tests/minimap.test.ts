import { describe, expect, it } from 'vitest';
import { frameFor, toGround, toMap } from '../src/ui/minimap.ts';

describe('minimap', () => {
  it('keeps every plane on the map, in order, however far out', () => {
    for (const end of ['27', '09'] as const) for (const w of [374, 300]) {
      const f = frameFor(w, end); let before = -1;
      for (let x = -40000; x <= 40000; x += 500) for (const z of [-9000, 0, 9000]) {
        const [u, v] = toMap(f, x, z); expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThanOrEqual(f.w); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(f.h);
        if (!z) { expect(u).toBeGreaterThanOrEqual(before); before = u; }
      }
    }
  });
  it('gives the room to the end the arrivals come from', () => {
    expect(frameFor(374, '27').right).toBeGreaterThan(frameFor(374, '27').left); expect(frameFor(374, '09').left).toBeGreaterThan(frameFor(374, '09').right);
  });
  it('gives the ground back where it is to scale, and nothing beyond', () => {
    const f = frameFor(374, '27'), [u, v] = toMap(f, 1500, 240), at = toGround(f, u, v)!;
    expect(at[0]).toBeCloseTo(1500); expect(at[1]).toBeCloseTo(240);
    expect(toGround(f, f.w - 10, v)).toBeNull();
  });
});
