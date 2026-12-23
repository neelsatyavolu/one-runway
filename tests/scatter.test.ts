import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { inside, levelFor, Scatter, sides, swept } from '../src/render/scatter.ts';

const eye = (x: number, y: number, z: number, at: [number, number, number]) => { const c = new PerspectiveCamera(45, 1.6, 1, 50000); c.position.set(x, y, z); c.lookAt(...at); c.updateMatrixWorld(); return c; };
describe('things in tiles', () => {
  const spots: [number, number][] = Array.from({ length: 400 }, (_, i) => [(i % 20) * 100 - 1000, Math.floor(i / 20) * 100 - 1000]);
  const matrices = new Float32Array(spots.flatMap(([x, z]) => new Matrix4().makeTranslation(x, 0, z).toArray())), colours = Float32Array.from({ length: 1200 }, (_, i) => Math.floor(i / 3));
  const made = () => new Scatter({ levels: [{ shape: new BoxGeometry(), from: 30 }, { shape: new BoxGeometry(), from: 8 }, { shape: null, from: 0 }], material: new MeshBasicMaterial(), matrices, colours, tall: 10 });
  const drawn = (s: Scatter) => s.group.children.flatMap((m) => { const k = m as InstancedMesh; return Array.from({ length: k.count }, (_, i) => [k.instanceMatrix.array[i * 16 + 12]!, k.instanceMatrix.array[i * 16 + 14]!, k.instanceColor!.array[i * 3]!] as const); });
  it('draws everything in view once, with its own colour', () => {
    const c = eye(0, 300, 1400, [0, 0, 0]), s = made(), p = sides(c); s.update(p, c.position, 1100); const all = drawn(s), seen = new Set(all.map((v) => v[2]));
    expect(seen.size).toBe(all.length); for (const [x, z, n] of all) expect([x, z]).toEqual(spots[n]);
    for (const [n, [x, z]] of spots.entries()) if (inside(p, x, 0, z, 0) && Math.hypot(x, 300, z - 1400) < 1000) expect(seen.has(n)).toBe(true);
  });
  it('leaves out what is behind the camera, and what is too small to see', () => {
    const s = made(), away = eye(0, 50, 1500, [0, 50, 3000]); s.update(sides(away), away.position, 1100); expect(drawn(s)).toHaveLength(0);
    const far = eye(0, 9000, 1, [0, 0, 0]); s.update(sides(far), far.position, 1100); expect(drawn(s)).toHaveLength(0);
  });
  it('keeps what throws a long shadow into view', () => {
    const p = sides(eye(0, 50, 0, [0, 50, -1000])), side = 400; // well off to the right, near by
    expect(swept(p, side, 0, -200, 10, 0, 0)).toBe(false); expect(swept(p, side, 0, -200, 10, -350, 0)).toBe(true); expect(swept(p, side, 0, -200, 10, 350, 0)).toBe(false);
  });
  it('uses the finer shape close by', () => { const l = [{ from: 30 }, { from: 8 }, { from: 0 }]; expect(levelFor(l, 50)).toBe(0); expect(levelFor(l, 10)).toBe(1); expect(levelFor(l, 1)).toBe(2); });
});
