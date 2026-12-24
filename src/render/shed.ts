// A mesh that never changes is needed only on the graphics card. Once it is there, the copy it was sent from is let go: some 70 MB an airport.
import { Box3, BufferAttribute, type BufferGeometry, type InterleavedBufferAttribute, type Object3D, type Mesh, Sphere, StaticDrawUsage, Vector3 } from 'three';

type Kept = BufferAttribute | InterleavedBufferAttribute;
/** The box and the ball round a shape, as three.js works them out but straight from its numbers. */
export function bounds(g: BufferGeometry): void {
  const at = g.attributes.position!; if (g.boundingSphere && g.boundingBox) return;
  if (!(at instanceof BufferAttribute) || !(at.array instanceof Float32Array) || at.itemSize !== 3) { if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); return; }
  const a = at.array; let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 3) { const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  g.boundingBox ??= new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)); if (g.boundingSphere) return;
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2; let far = 0; for (let i = 0; i < a.length; i += 3) { const dx = a[i]! - x, dy = a[i + 1]! - y, dz = a[i + 2]! - z, d = dx * dx + dy * dy + dz * dz; if (d > far) far = d; }
  g.boundingSphere = new Sphere(new Vector3(x, y, z), Math.sqrt(far));
}
/** Lets go of the arrays of everything still under `o`, each as it is sent. Sizes are worked out first, for they are read from the arrays. */
export function shed(o: Object3D): void {
  o.traverse((m) => {
    const g = (m as Mesh).geometry; if (!g?.attributes?.position) return;
    bounds(g);
    for (const a of [g.index, ...(Object.values(g.attributes) as Kept[])]) {
      if (!a) continue; const from = 'isInterleavedBufferAttribute' in a ? a.data : (a as BufferAttribute); if (from.usage !== StaticDrawUsage) continue;
      from.onUpload(() => { from.array = from.array.slice(0, 0); });
    }
  });
}
