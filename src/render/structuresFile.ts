// The packed buildings: a length, a JSON list of tiles, then a few streams that run through all of them. Buildings are mostly boxes, so a
// corner nearly always repeats a place, a coordinate or a direction seen a moment ago: each is written as how long ago that was.
interface Entry { x: number; z: number; group: number; tower: boolean; corners: number; runs: number[]; low: number[]; high: number[] }
export interface Head { step: number; sizes: number[]; tiles: Entry[] }
/** Positions are whole steps from (x, 0, z), their fourth number the material; `runs` are corner counts for parts from broad to thin. */
export interface StructureTile { x: number; z: number; step: number; group: number; tower: boolean; runs: number[]; low: number[]; high: number[]; position: Int16Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; uv: Int16Array<ArrayBuffer> | null; index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> }

/** How many places, coordinates, directions and surface places back a corner may point. */
export const PLACES = 128, ALONG = 8, WAYS = 16, SPOTS = 8, NEW = 255;
/** Streams, in order: how a place is told; x, y, z, each as how it is told and the low and high half of a new one; how a direction is told and its three parts; the material; u and v like x; and the triangles, each corner as how far it is behind the first unused one. */
export const STREAMS = 22;

/** The last few numbers seen, the latest first. */
export class Recent {
  readonly list: Int32Array; size = 0;
  constructor(most: number) { this.list = new Int32Array(most); }
  /** The one `back` places ago, brought to the front. */
  take(back: number): number { const l = this.list, v = l[back]!; for (let i = back; i > 0; i--) l[i] = l[i - 1]!; return (l[0] = v); }
  add(v: number): number { const l = this.list; if (this.size < l.length) this.size++; for (let i = this.size - 1; i > 0; i--) l[i] = l[i - 1]!; return (l[0] = v); }
}
/** Each tile with its thin parts, which come in a file of their own, put after its broad ones. */
export function joinTiles(broad: readonly StructureTile[], thin: readonly StructureTile[]): StructureTile[] {
  if (broad.length !== thin.length) throw new Error('the two halves of the buildings do not match');
  return broad.map((b, i) => {
    const t = thin[i]!, n = b.position.length / 4, corners = n + t.position.length / 4, index = corners > 65535 ? new Uint32Array(b.index.length + t.index.length) : new Uint16Array(b.index.length + t.index.length);
    if (b.x !== t.x || b.z !== t.z || b.group !== t.group || b.tower !== t.tower) throw new Error('the two halves of the buildings do not match');
    const both = <A extends Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer>>(p: A, q: A): A => { const out = new (p.constructor as new (n: number) => A)(p.length + q.length); out.set(p); out.set(q, p.length); return out; };
    index.set(b.index); for (let k = 0; k < t.index.length; k++) index[b.index.length + k] = t.index[k]! + n;
    return { ...b, runs: b.runs.map((r, k) => r + t.runs[k]!), position: both(b.position, t.position), normal: both(b.normal, t.normal), uv: b.uv && t.uv ? both(b.uv, t.uv) : null, index };
  });
}
const signed = (n: number): number => (n & 1 ? -(n + 1) / 2 : n / 2);

export function unpackStructures(file: ArrayBuffer): StructureTile[] {
  const size = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as Head; let from = 4 + size;
  const s = head.sizes.map((n) => { const a = new Uint8Array(file, from, n); from += n; return a; }), at = new Uint32Array(STREAMS); if (s.length !== STREAMS || from !== file.byteLength) throw new Error('buildings.bin is damaged');
  const next = (k: number): number => s[k]![at[k]!++]!;
  /** A whole number, seven bits at a time. */
  const count7 = (): number => { let v = 0; for (let up = 0; ; up += 7) { const b = next(21); v |= (b & 127) << up; if (b < 128) return v; } };
  /** A coordinate: seen lately, or so far from the last one. Its streams are k, k + 1 and k + 2. */
  const along = (k: number, seen: Recent): number => { const c = next(k); return c === NEW ? seen.add((seen.list[0]! + signed(next(k + 1) | (next(k + 2) << 8))) << 16 >> 16) : seen.take(c); };
  return head.tiles.map((t) => {
    const n = t.corners, position = new Int16Array(n * 4), normal = new Int8Array(n * 4), uv = t.group ? new Int16Array(n * 2) : null, axes = [0, 1, 2].map(() => new Recent(ALONG)), places = new Recent(PLACES), ways = new Recent(WAYS), spots = [0, 1].map(() => new Recent(SPOTS));
    for (let i = 0; i < n; i++) { // a place is remembered by the corner that had it
      const p = next(0), was = p === NEW ? places.add(i) : places.take(p);
      if (p === NEW) for (let a = 0; a < 3; a++) position[i * 4 + a] = along(1 + a * 3, axes[a]!); else for (let a = 0; a < 3; a++) position[i * 4 + a] = position[was * 4 + a]!;
      position[i * 4 + 3] = next(14);
      const w = next(10), way = w === NEW ? ways.add(next(11) | (next(12) << 8) | (next(13) << 16)) : ways.take(w); normal[i * 4] = way; normal[i * 4 + 1] = way >> 8; normal[i * 4 + 2] = way >> 16;
      if (uv) { uv[i * 2] = along(15, spots[0]!); uv[i * 2 + 1] = along(18, spots[1]!); }
    }
    const count = t.runs.reduce((a, b) => a + b, 0), index = n > 65535 ? new Uint32Array(count) : new Uint16Array(count); let fresh = 0; // corners are in the order they are first used
    for (let i = 0; i < count; i++) { const back = count7(); index[i] = fresh - back; if (!back) fresh++; }
    return { x: t.x, z: t.z, step: 1 / head.step, group: t.group, tower: t.tower, runs: t.runs, low: t.low, high: t.high, position, normal, uv, index };
  });
}
