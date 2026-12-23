import { expect, it } from 'vitest';
import { seated } from '../src/render/buildings.ts';

it('sets buildings and trees down on the land that is drawn', () => {
  const t = seated({ buildings: [{ p: [0, 0, 10, 0, 10, 10, 0, 10], h: 5, y: 34, c: [0, 0, 0], k: 0 }], trees: [4, 30, 6], piers: [] }, (x, z) => x + z);
  expect(t.buildings[0]!.y).toBe(10); expect(t.buildings[0]!.h).toBe(5); expect(t.trees).toEqual([4, 10, 6]);
});
