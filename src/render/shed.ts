// A mesh that never changes is needed only on the graphics card. Once it is there, the copy it was sent from is let go: some 70 MB an airport.
import { type BufferAttribute, type InterleavedBufferAttribute, type Object3D, type Mesh, StaticDrawUsage } from 'three';

type Kept = BufferAttribute | InterleavedBufferAttribute;
/** Lets go of the arrays of everything still under `o`, each as it is sent. Sizes are worked out first, for they are read from the arrays. */
export function shed(o: Object3D): void {
  o.traverse((m) => {
    const g = (m as Mesh).geometry; if (!g?.attributes?.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
    for (const a of [g.index, ...(Object.values(g.attributes) as Kept[])]) {
      if (!a) continue; const from = 'isInterleavedBufferAttribute' in a ? a.data : (a as BufferAttribute); if (from.usage !== StaticDrawUsage) continue;
      from.onUpload(() => { from.array = from.array.slice(0, 0); });
    }
  });
}
