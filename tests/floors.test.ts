import { describe, expect, it } from 'vitest';
import { floors } from '../src/render/buildings.ts';

describe('windows on a wall', () => {
  it('begin at the ground and end at the roof, in whole floors', () => {
    const [foot, top] = floors(1, -2.5, 4, 15.5); expect(foot).toBeLessThan(0); expect(top / 3.7).toBeCloseTo(3, 2);
    expect(floors(0, -2.5, 40, 43)[1] / 3.1).toBeCloseTo(1, 2);
  });
  it('are left alone on sheds and very low walls', () => { expect(floors(4, -2.5, 0, 8)).toEqual([-2.5, 8]); expect(floors(1, -2.5, 0, 2)).toEqual([-2.5, 2]); });
});
