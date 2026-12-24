// Shapes hold their directions and colours in half the room, finer still than the screen can show.
import { BufferAttribute, type BufferGeometry, DataUtils, Float16BufferAttribute, type Mesh, type Object3D, StaticDrawUsage } from 'three';

const floats = (a: unknown, wide: number): Float32Array | null => (a instanceof BufferAttribute && !('isInstancedBufferAttribute' in a) && a.array instanceof Float32Array && a.usage === StaticDrawUsage && a.itemSize >= wide ? a.array : null);
const within = (a: Float32Array, most: number): boolean => { for (let i = 0; i < a.length; i++) if (!(Math.abs(a[i]!) <= most)) return false; return true; };
/** Directions to 16 bits, colours to half floats (whole numbers stay whole up to 2,048), and surface places left out where there are none. */
export function slim(g: BufferGeometry): void {
  const { normal, color, uv } = g.attributes, n = floats(normal, 3), c = floats(color, 3), u = floats(uv, 2);
  if (n && normal!.itemSize === 3 && within(n, 1.0001)) {
    const out = new Int16Array((n.length / 3) * 4), short = (v: number): number => Math.round((v > 1 ? 1 : v < -1 ? -1 : v) * 32767);
    for (let i = 0, k = 0; i < n.length; i += 3, k += 4) { out[k] = short(n[i]!); out[k + 1] = short(n[i + 1]!); out[k + 2] = short(n[i + 2]!); }
    g.setAttribute('normal', new BufferAttribute(out, 4, true));
  }
  if (c && color!.itemSize === 4 && within(c, 2048)) {
    const out = new Uint16Array(c.length); // most corners share their neighbour's colour
    for (let i = 0; i < c.length; i++) out[i] = i > 3 && c[i] === c[i - 4] ? out[i - 4]! : DataUtils.toHalfFloat(c[i]!);
    g.setAttribute('color', new Float16BufferAttribute(out, 4));
  }
  if (u && within(u, 0)) g.deleteAttribute('uv'); // the card reads zero for it all the same
}
/** Every shape under `root` that is big enough to matter. */
export function bulky(root: Object3D, least = 400): BufferGeometry[] {
  const all = new Set<BufferGeometry>(); root.traverse((o) => { const g = (o as Mesh).isMesh ? (o as Mesh).geometry : null; if (g && (g.attributes.position?.count ?? 0) >= least) all.add(g); }); return [...all];
}
