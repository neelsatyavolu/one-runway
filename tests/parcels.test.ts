import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CELL, coarse } from '../src/render/coarse.ts';
import { Parcel, joined, winding } from '../src/render/parcels.ts';
import { inside, sides } from '../src/render/scatter.ts';

/** A sheet of `n` by `n` squares, 10 m each, every corner its own. */
function sheet(n: number): Mesh {
  const at: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i - n / 2) * 10, z = (j - n / 2) * 10; at.push(x, 0, z, x, 0, z + 10, x + 10, 0, z, x + 10, 0, z, x, 0, z + 10, x + 10, 0, z + 10); }
  return new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)), new MeshBasicMaterial());
}
const drawn = (m: Mesh): number[] => m.geometry.groups.flatMap((g) => Array.from({ length: g.count }, (_, i) => m.geometry.index!.getX(g.start + i)));

describe('a mesh drawn only where the camera looks', () => {
  it('winds through every patch once, always to a neighbour', () => {
    const at = new Map<number, [number, number]>(); for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) at.set(winding(x, y), [x, y]);
    expect(at.size).toBe(256); for (let d = 1; d < 256; d++) { const [a, b] = at.get(d - 1)!, [x, y] = at.get(d)!; expect(Math.abs(a - x) + Math.abs(b - y)).toBe(1); }
  });
  it('joins the closest runs first', () => { expect(joined([[0, 3], [6, 9], [10, 12], [30, 33]], 2)).toEqual([[0, 12], [30, 33]]); expect(joined([], 3)).toEqual([]); });
  it('keeps every triangle, and draws all that are in view but not the whole', () => {
    const m = sheet(120), at = m.geometry.getAttribute('position'), all = at.count; m.updateMatrixWorld(); const p = Parcel.of(m)!; expect(p).not.toBeNull();
    expect(new Set(m.geometry.index!.array).size).toBe(all);
    for (const turn of [0, 1.1, 2.7, 4.4]) {
      const c = new PerspectiveCamera(50, 1.6, 1, 5000); c.position.set(40, 60, -30); c.lookAt(40 + Math.cos(turn) * 300, 0, -30 + Math.sin(turn) * 300); c.updateMatrixWorld(); const planes = sides(c); p.update(planes, { x: 0, z: 0 });
      const got = new Set(drawn(m)); expect(m.geometry.groups.length).toBeLessThanOrEqual(3); expect(got.size).toBeLessThan(all * 0.75);
      for (let i = 0; i < all; i++) if (inside(planes, at.getX(i), at.getY(i), at.getZ(i), 0)) expect(got.has(i)).toBe(true);
    }
  });
  it('leaves small meshes and moving ones alone', () => { expect(Parcel.of(sheet(20))).toBeNull(); const m = sheet(120); m.scale.setScalar(2); m.updateMatrixWorld(); expect(Parcel.of(m)).toBeNull(); });
});
describe('a plainer shape for far off', () => {
  it('keeps its size and stands where it stood', () => {
    const g = new BoxGeometry(6, 2.4, 2.2, 40, 16, 16).translate(0, 1.2, 0), far = coarse(g); far.computeBoundingBox(); expect(far.index!.count).toBeLessThan(g.index!.count / 2);
    expect(far.boundingBox!.min.y).toBeCloseTo(0, 5); for (const [k, v] of [['x', 6], ['y', 2.4], ['z', 2.2]] as const) expect(Math.abs(far.boundingBox!.max[k] - far.boundingBox!.min[k] - v)).toBeLessThan(CELL);
  });
});
