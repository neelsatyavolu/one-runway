// The painted lines of San Francisco as tools/flightline/paint.py packs them: outlines in tiles, cut into triangles here.
import { Earcut } from 'three/src/extras/Earcut.js';

/** One tile: where its middle is, and its runs of the index: the service roads' surface, and the paint close up and from afar. */
export interface PaintTile { x: number; z: number; road: [number, number]; close: [number, number]; afar: [number, number] }
/** Corners as x, colour, z; the colour is a place in the painter's list. `out` is the way each moves as its shape grows by a metre, in 1/50 m. */
export interface PaintMesh { corners: Float32Array; out: Int8Array; index: Uint32Array; tiles: PaintTile[] }
export const FINE = 32;
const ROAD = 5;
/** Half a tile's diagonal, and a little. */
export const REACH = 200;

const area = (p: readonly number[], from: number, to: number): number => { let a = 0; for (let i = from, j = to - 1; i < to; j = i++) a += p[j * 2]! * p[i * 2 + 1]! - p[i * 2]! * p[j * 2 + 1]!; return Math.abs(a / 2); };
/** Moves corners from..to of a ring outwards (a hole's inwards), so that every side goes one metre: no more than two and a half at a sharp one. */
function grow(flat: readonly number[], from: number, to: number, hole: boolean, out: Int8Array, at: number): void {
  let turn = 0; for (let i = from, j = to - 1; i < to; j = i++) turn += flat[j * 2]! * flat[i * 2 + 1]! - flat[i * 2]! * flat[j * 2 + 1]!;
  const way = turn > 0 !== hole ? 1 : -1, side = (i: number, j: number) => { const x = flat[j * 2]! - flat[i * 2]!, z = flat[j * 2 + 1]! - flat[i * 2 + 1]!, l = Math.hypot(x, z) || 1; return [(z / l) * way, (-x / l) * way] as const; };
  for (let i = from; i < to; i++) { const a = side(i === from ? to - 1 : i - 1, i), b = side(i, i + 1 === to ? from : i + 1), x = a[0] + b[0], z = a[1] + b[1], k = 50 * Math.min(2 / Math.max(x * x + z * z, 0.1), 2.5 / Math.max(Math.hypot(x, z), 0.1)); out[(at + i) * 2] = Math.round(x * k); out[(at + i) * 2 + 1] = Math.round(z * k); }
}
/** `check`, for the tests, is told each shape's place, its area and that of its triangles. */
export function unpackPaint(file: ArrayBuffer, check?: (x: number, z: number, want: number, got: number) => void): PaintMesh {
  const v = new DataView(file), n = v.getUint32(0, true), halves = Array.from({ length: n * 2 }, (_, i) => { const o = 4 + (i >> 1) * 24 + 8 + (i & 1) * 8; return { rings: v.getUint32(o, true), corners: v.getUint32(o + 4, true) }; });
  const rings = halves.reduce((s, h) => s + h.rings, 0), total = halves.reduce((s, h) => s + h.corners, 0); let o = 4 + n * 24;
  const kind = new Uint8Array(file, o, rings); o += rings + (rings % 2); const size = new Uint16Array(file, o, rings); o += rings * 2;
  const steps = (at: number): Int32Array => { let sum = 0; const lo = new Uint8Array(file, at, total), hi = new Uint8Array(file, at + total, total); return Int32Array.from(lo, (b, i) => { const z = b | (hi[i]! << 8); return (sum += z & 1 ? -(z + 1) / 2 : z / 2); }); };
  const xs = steps(o), zs = steps(o + total * 2), corners = new Float32Array(total * 3), out = new Int8Array(total * 2), index: number[] = [], under: number[] = [], tiles: PaintTile[] = []; let r = 0, c = 0;
  halves.forEach((h, i) => {
    const x = v.getInt32(4 + (i >> 1) * 24, true), z = v.getInt32(8 + (i >> 1) * 24, true), from = index.length, below = under.length;
    for (const end = r + h.rings; r < end;) {
      const base = c, colour = kind[r]! & 127, holes: number[] = [], flat: number[] = [];
      do { if (c > base) holes.push(c - base); for (let k = size[r]!; k--; c++) { const px = xs[c]! / FINE, pz = zs[c]! / FINE; flat.push(px, pz); corners[c * 3] = x + px; corners[c * 3 + 1] = colour; corners[c * 3 + 2] = z + pz; } r++; } while (r < end && kind[r]! & 128);
      const t = Earcut.triangulate(flat, holes), into = colour === ROAD ? under : index, ends = [0, ...holes, flat.length / 2]; for (let k = 0; k + 1 < ends.length; k++) grow(flat, ends[k]!, ends[k + 1]!, k > 0, out, base);
      if (check) { const cuts = [0, ...holes, flat.length / 2]; let got = 0; for (let k = 0; k < t.length; k += 3) got += area([0, 1, 2].flatMap((j) => [flat[t[k + j]! * 2]!, flat[t[k + j]! * 2 + 1]!]), 0, 3); check(x + flat[0]!, z + flat[1]!, area(flat, 0, cuts[1]!) - holes.reduce((s, _, j) => s + area(flat, cuts[j + 1]!, cuts[j + 2]!), 0), got); }
      for (let k = 0; k < t.length; k += 3) { // all of them face up
        const [a, b, d] = [t[k]!, t[k + 1]!, t[k + 2]!], up = (flat[b * 2]! - flat[a * 2]!) * (flat[d * 2 + 1]! - flat[a * 2 + 1]!) - (flat[b * 2 + 1]! - flat[a * 2 + 1]!) * (flat[d * 2]! - flat[a * 2]!) < 0;
        into.push(base + a, base + (up ? b : d), base + (up ? d : b));
      }
    }
    const run: [number, number] = [from, index.length - from]; if (i & 1) tiles[i >> 1]!.afar = run; else tiles.push({ x, z, road: [below, under.length - below], close: run, afar: [0, 0] });
  });
  // all that is drawn close up lies together, and all that is drawn from afar, each in strips to and fro: what is in view is then a few long runs
  const wide = 3 * REACH, row = (t: PaintTile) => Math.floor(t.z / wide); tiles.sort((a, b) => row(a) - row(b) || (row(a) % 2 ? b.x - a.x : a.x - b.x));
  const packed = new Uint32Array(under.length + index.length); let to = 0;
  for (const level of ['road', 'close', 'afar'] as const) for (const t of tiles) { const [from, n] = t[level]; packed.set((level === 'road' ? under : index).slice(from, from + n), to); t[level] = [to, n]; to += n; }
  return { corners, out, index: packed, tiles };
}
