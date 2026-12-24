// Shapes hold their directions and colours in half the room, finer still than the screen can show.
import { BufferAttribute, type BufferGeometry, DataUtils, Float16BufferAttribute, type Mesh, type Object3D, StaticDrawUsage } from 'three';

const floats = (a: unknown, wide: number): Float32Array | null => (a instanceof BufferAttribute && !('isInstancedBufferAttribute' in a) && a.array instanceof Float32Array && a.usage === StaticDrawUsage && a.itemSize >= wide ? a.array : null);
/** Directions to 16 bits, colours to half floats (whole numbers stay whole up to 2,048), and surface places left out where there are none. */
export function slim(g: BufferGeometry): void {
  const { normal, color, uv } = g.attributes, n = floats(normal, 3), c = floats(color, 3), u = floats(uv, 2);
  if (n && normal!.itemSize === 3 && n.every((v) => Math.abs(v) <= 1.0001)) {
    const out = new Int16Array((n.length / 3) * 4); for (let i = 0, k = 0; i < n.length; i += 3, k += 4) for (let q = 0; q < 3; q++) out[k + q] = Math.round(Math.max(-1, Math.min(1, n[i + q]!)) * 32767);
    g.setAttribute('normal', new BufferAttribute(out, 4, true));
  }
  if (c && color!.itemSize === 4 && c.every((v) => Math.abs(v) <= 2048)) g.setAttribute('color', new Float16BufferAttribute(Uint16Array.from(c, DataUtils.toHalfFloat), 4));
  if (u && u.every((v) => v === 0)) g.deleteAttribute('uv'); // the card reads zero for it all the same
}
/** Every shape under `root` that is big enough to matter. */
export function slimAll(root: Object3D, least = 400): void {
  const seen = new Set<BufferGeometry>(); root.traverse((o) => { const g = (o as Mesh).isMesh ? (o as Mesh).geometry : null; if (g && !seen.has(g) && (g.attributes.position?.count ?? 0) >= least) { seen.add(g); slim(g); } });
}
