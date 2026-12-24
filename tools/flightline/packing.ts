// The other half of src/render/structuresFile.ts: writes the streams it reads.
import { ALONG, NEW, PLACES, Recent, SPOTS, STREAMS, WAYS, type Head, type StructureTile } from '../../src/render/structuresFile.ts';

const unsigned = (v: number): number => (v < 0 ? -2 * v - 1 : 2 * v);
export function packStructures(tiles: readonly StructureTile[], step: number): Uint8Array<ArrayBuffer> {
  const s = Array.from({ length: STREAMS }, (): number[] => []);
  const along = (k: number, seen: Recent, v: number): void => {
    const c = seen.list.subarray(0, seen.size).indexOf(v); if (c >= 0) { s[k]!.push(c); seen.take(c); return; }
    const d = unsigned(((v - seen.list[0]!) << 16) >> 16); s[k]!.push(NEW); s[k + 1]!.push(d & 255); s[k + 2]!.push(d >> 8); seen.add(v);
  };
  for (const t of tiles) {
    const { position: p, normal: o, uv } = t, axes = [0, 1, 2].map(() => new Recent(ALONG)), places = new Recent(PLACES), ways = new Recent(WAYS), spots = [0, 1].map(() => new Recent(SPOTS));
    for (let i = 0; i < p.length; i += 4) {
      let had = -1; for (let k = 0; k < places.size && had < 0; k++) { const j = places.list[k]! * 4; if (p[j] === p[i] && p[j + 1] === p[i + 1] && p[j + 2] === p[i + 2]) had = k; }
      if (had >= 0) { s[0]!.push(had); places.take(had); } else { s[0]!.push(NEW); places.add(i / 4); for (let a = 0; a < 3; a++) along(1 + a * 3, axes[a]!, p[i + a]!); }
      s[14]!.push(p[i + 3]!); const way = (o[i]! & 255) | ((o[i + 1]! & 255) << 8) | ((o[i + 2]! & 255) << 16), w = ways.list.subarray(0, ways.size).indexOf(way);
      if (w >= 0) { s[10]!.push(w); ways.take(w); } else { s[10]!.push(NEW); s[11]!.push(way & 255); s[12]!.push((way >> 8) & 255); s[13]!.push(way >> 16); ways.add(way); }
      if (uv) { along(15, spots[0]!, uv[i / 2]!); along(18, spots[1]!, uv[i / 2 + 1]!); }
    }
    let fresh = 0; for (const v of t.index) { let back = fresh - v; if (back < 0) throw new Error('corners must be in the order they are used'); if (!back) fresh++; for (; back > 127; back >>= 7) s[21]!.push(128 | (back & 127)); s[21]!.push(back); }
  }
  const head: Head = { step, sizes: s.map((b) => b.length), tiles: tiles.map((t) => ({ x: t.x, z: t.z, group: t.group, tower: t.tower, corners: t.position.length / 4, runs: t.runs, low: t.low, high: t.high })) };
  const text = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(4 + text.length + head.sizes.reduce((a, b) => a + b, 0)); new DataView(out.buffer).setUint32(0, text.length, true); out.set(text, 4);
  let at = 4 + text.length; for (const b of s) { out.set(b, at); at += b.length; } return out;
}
/** The broad (runs 0 and 1) or the thin parts of a tile, with only the corners they use. */
export function part(t: StructureTile, thin: boolean): StructureTile {
  const broad = t.runs[0]! + t.runs[1]!, now = thin ? t.index.slice(broad) : t.index.slice(0, broad), to = new Map<number, number>(); for (const v of now) if (!to.has(v)) to.set(v, to.size);
  const take = <A extends Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer>>(from: A, each: number): A => { const out = new (from.constructor as new (n: number) => A)(to.size * each); for (const [v, i] of to) for (let k = 0; k < each; k++) out[i * each + k] = from[v * each + k]!; return out; };
  return { ...t, runs: t.runs.map((r, i) => (i > 1 === thin ? r : 0)), position: take(t.position, 4), normal: take(t.normal, 4), uv: t.uv && take(t.uv, 2), index: now.map((v) => to.get(v)!) as StructureTile['index'] };
}
