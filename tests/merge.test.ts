import { expect, it } from 'vitest';
import { clearance } from '../src/render/merge.ts';
import type { P3 } from '../src/render/roads.ts';
const line = (x: number, z: number, dx: number, dz: number, n: number, up = 0): P3[] => Array.from({ length: n }, (_, i) => [x + dx * i, z + dz * i, up]);
const main = line(0, 0, 6, 0, 30), side = line(90, 0, 0, 6, 10), bridge = line(30, -60, 0, 6, 20, 7), next = line(174, 0, 6, 0, 10), at = clearance([main, side, bridge, next], [4.4, 4.4, 4.4, 4.4], () => 0);
it('opens the edge line of a road at the mouth of another', () => { expect(at(0, 90, 3.5, 0)).toBeLessThan(-2); expect(at(0, 93, 3.5, 0)).toBeLessThan(0); expect(at(0, 96, 3.5, 0)).toBeGreaterThan(0); expect(at(0, 90, -3.5, 0)).toBeGreaterThan(0); });
it('ends the edge lines of a side road where it meets the main one', () => { expect(at(1, 93.5, 1, 0)).toBeLessThan(0); expect(at(1, 93.5, 12, 0)).toBeGreaterThan(0); });
it('leaves alone a road that passes above, and one that only goes on as another', () => { expect(at(0, 30, 3.5, 0)).toBeGreaterThan(0); expect(at(0, 173.5, 3.5, 0)).toBeGreaterThan(0); expect(at(3, 174.5, 3.5, 0)).toBeGreaterThan(0); });
