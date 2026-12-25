// Corners that are the same in every way are worked out once by the card, however many triangles meet there.
import { BufferAttribute, type BufferGeometry, DynamicDrawUsage, type Object3D, type Mesh } from 'three';

/** Gives a shape that repeats its corners a list of the different ones. Nothing about how it looks changes. */
export function share(g: BufferGeometry): void {
  const names = Object.keys(g.attributes).filter((k) => !('isInstancedBufferAttribute' in g.attributes[k]!)), own = names.map((k) => g.attributes[k]!), n = own[0]?.count ?? 0;
  if (!n || own.some((a) => !(a instanceof BufferAttribute) || a.count !== n || !a.array.length)) return;
  const bytes = own.map((a) => { const v = (a as BufferAttribute).array as Float32Array, w = v.BYTES_PER_ELEMENT * a.itemSize; return w % 4 || v.byteOffset % 4 ? { v: new Uint8Array(v.buffer, v.byteOffset, v.byteLength), w } : { v: new Uint32Array(v.buffer, v.byteOffset, v.byteLength >> 2), w: w >> 2 }; }), kinds = bytes.length;
  let size = 4; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), to = new Uint32Array(n), first: number[] = [];
  const same = (a: number, b: number): boolean => { for (let j = 0; j < kinds; j++) { const { v, w } = bytes[j]!; for (let k = 0; k < w; k++) if (v[a * w + k] !== v[b * w + k]) return false; } return true; };
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (let j = 0; j < kinds; j++) { const { v, w } = bytes[j]!; for (let k = 0; k < w; k++) { h = Math.imul(h ^ v[i * w + k]!, 0x9e3779b1); h ^= h >>> 15; } }
    for (let s = h & (size - 1); ; s = (s + 1) & (size - 1)) { const had = table[s]!; if (had < 0) { table[s] = first.length; to[i] = first.length; first.push(i); break; } if (same(first[had]!, i)) { to[i] = had; break; } }
  }
  if (first.length > n * 0.9) return;
  own.forEach((a, k) => { const from = (a as BufferAttribute).array, w = a.itemSize, out = new (from.constructor as Float32ArrayConstructor)(first.length * w); for (let j = 0; j < first.length; j++) { const i = first[j]! * w; for (let q = 0; q < w; q++) out[j * w + q] = from[i + q]!; } g.setAttribute(names[k]!, new BufferAttribute(out, w, a.normalized)); });
  const was = g.index, count = was?.count ?? n, list = first.length > 65535 ? new Uint32Array(count) : new Uint16Array(count); for (let i = 0; i < count; i++) list[i] = to[was ? was.getX(i) : i]!;
  g.setIndex(new BufferAttribute(list, 1));
}
/** The shapes under `root` worth it: those without a list, or with nearly every corner said again. */
export function repeating(root: Object3D): BufferGeometry[] {
  const seen = new Set<BufferGeometry>(), out: BufferGeometry[] = [];
  root.traverse((o) => {
    const g = (o as Mesh).isMesh ? (o as Mesh).geometry : null, n = g?.attributes.position?.count ?? 0; if (!g || seen.has(g) || g.drawRange.start || g.drawRange.count !== Infinity || (g.attributes.position as BufferAttribute | undefined)?.usage === DynamicDrawUsage) return; seen.add(g); // one that changes keeps its corners
    if (n > 60 && (!g.index || n > (g.index.count / 3) * 1.95)) out.push(g);
  });
  return out;
}
