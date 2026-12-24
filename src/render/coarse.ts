// The same thing for further off: corners closer together than `cell` metres become one, and faces left without any width go.
// Used only where that is less than a pixel, so it looks no different.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Metres that count as one, and the most pixels a metre may take where that is used. */
export const CELL = 0.45, PLAIN_BELOW = 1.5;
export function coarse(g: BufferGeometry, cell = CELL): BufferGeometry {
  const names = Object.keys(g.attributes).filter((k) => !('isInstancedBufferAttribute' in g.attributes[k]!)), at = g.getAttribute('position'), facing = g.getAttribute('normal'), n = g.index?.count ?? at.count;
  const first = new Map<string, number>(), corner = (i: number): number => { const k = `${Math.round(at.getX(i) / cell)},${Math.round(at.getY(i) / cell)},${Math.round(at.getZ(i) / cell)}`, was = first.get(k); if (was !== undefined) return was; first.set(k, i); return i; };
  // corners are met lowest first, so what stands on the ground keeps standing on it
  for (const i of [...Array(at.count).keys()].sort((a, b) => at.getY(a) - at.getY(b))) corner(i);
  const out: Record<string, number[]> = Object.fromEntries(names.map((k) => [k, []])), index: number[] = [], made = new Map<string, number>(), faces = new Set<string>(), a = new Vector3(), b = new Vector3(), c = new Vector3(), was = new Vector3();
  for (let t = 0; t < n; t += 3) {
    const own = [0, 1, 2].map((k) => g.index?.getX(t + k) ?? t + k) as [number, number, number], to = own.map(corner) as [number, number, number]; if (to[0] === to[1] || to[1] === to[2] || to[0] === to[2]) continue;
    a.fromBufferAttribute(at, to[0]); b.fromBufferAttribute(at, to[1]).sub(a); c.fromBufferAttribute(at, to[2]).sub(a); b.cross(c); if (b.lengthSq() < 1e-8) continue;
    if (b.dot(was.fromBufferAttribute(facing, own[0])) < 0) continue; // turned inside out by the move
    const key = [...to].sort((p, q) => p - q).join() + (b.x + b.y * 2 + b.z * 4 > 0); if (faces.has(key)) continue; faces.add(key);
    own.forEach((i, k) => {
      const v = names.map((name) => { const s = g.attributes[name]!, from = name === 'position' ? to[k]! : i; return Array.from({ length: s.itemSize }, (_, j) => s.getComponent(from, j)); }), id = v.map((l) => l.map((x) => x.toFixed(2)).join()).join('|');
      let m = made.get(id); if (m === undefined) { m = made.size; made.set(id, m); names.forEach((name, j) => out[name]!.push(...v[j]!)); } index.push(m);
    });
  }
  const r = new BufferGeometry(); for (const name of names) r.setAttribute(name, new BufferAttribute(new Float32Array(out[name]!), g.attributes[name]!.itemSize)); r.setIndex(index); return r;
}
