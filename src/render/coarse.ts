// The same thing for further off: corners closer together than `cell` metres become one, and faces left without any width go.
// Used only where that is less than a pixel, so it looks no different.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Metres that count as one, and the most pixels a metre may take where that is used. */
export const CELL = 0.45, PLAIN_BELOW = 1.5;
/** A plain array of an attribute's numbers. */
const plain = (g: BufferGeometry, name: string): Float32Array => { const a = g.attributes[name]!, out = new Float32Array(a.count * a.itemSize); for (let i = 0, k = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) out[k++] = a.getComponent(i, j); return out; };
export function coarse(g: BufferGeometry, cell = CELL): BufferGeometry {
  const names = Object.keys(g.attributes).filter((k) => !('isInstancedBufferAttribute' in g.attributes[k]!)), count = g.attributes.position!.count, n = g.index?.count ?? count;
  const parts = names.map((name) => ({ name, size: g.attributes[name]!.itemSize, from: plain(g, name), out: [] as number[] })), at = parts.find((p) => p.name === 'position')!.from, facing = parts.find((p) => p.name === 'normal')!.from;
  // corners are met lowest first, so what stands on the ground keeps standing on it
  const first = new Map<number, number>(), stands = new Uint32Array(count), slot = (v: number) => Math.round(v / cell) + 65536, order = Uint32Array.from({ length: count }, (_, i) => i).sort((a, b) => at[a * 3 + 1]! - at[b * 3 + 1]! || a - b);
  for (const i of order) { const k = (slot(at[i * 3]!) * 131072 + slot(at[i * 3 + 1]!)) * 131072 + slot(at[i * 3 + 2]!), was = first.get(k); if (was === undefined) first.set(k, i); stands[i] = was ?? i; }
  const index: number[] = [], made = new Map<string, number>(), faces = new Set<string>(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let t = 0; t < n; t += 3) {
    const own = [0, 1, 2].map((k) => g.index?.getX(t + k) ?? t + k), to = own.map((i) => stands[i]!); if (to[0] === to[1] || to[1] === to[2] || to[0] === to[2]) continue;
    a.fromArray(at, to[0]! * 3); b.fromArray(at, to[1]! * 3).sub(a); c.fromArray(at, to[2]! * 3).sub(a); b.cross(c); if (b.lengthSq() < 1e-8) continue;
    const o = own[0]! * 3; if (b.x * facing[o]! + b.y * facing[o + 1]! + b.z * facing[o + 2]! < 0) continue; // turned inside out by the move
    const key = `${[...to].sort((p, q) => p - q).join()}${b.x + b.y * 2 + b.z * 4 > 0}`; if (faces.has(key)) continue; faces.add(key);
    own.forEach((i, k) => {
      let id = String(to[k]); for (const p of parts) if (p.from !== at) for (let j = 0; j < p.size; j++) id += ` ${Math.round(p.from[i * p.size + j]! * 100)}`;
      let m = made.get(id); if (m === undefined) { m = made.size; made.set(id, m); for (const p of parts) { const f = (p.from === at ? to[k]! : i) * p.size; for (let j = 0; j < p.size; j++) p.out.push(p.from[f + j]!); } } index.push(m);
    });
  }
  const r = new BufferGeometry(); for (const p of parts) r.setAttribute(p.name, new BufferAttribute(new Float32Array(p.out), p.size)); r.setIndex(index); return r;
}
