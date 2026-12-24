// The packed buildings (tools/flightline/pack.mjs): a length, a JSON list of tiles, then each tile's streams.
export interface Decoder { decodeGltfBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array, mode: string, filter?: string): void }
type Piece = [from: number, length: number];
interface Entry { x: number; z: number; group: number; tower: boolean; corners: number; runs: number[]; low: number[]; high: number[]; wide: 2 | 4; pos: Piece; normal: Piece; index: Piece; uv?: Piece }
/** Positions are whole steps from (x, 0, z), their fourth number the material; `runs` are corner counts for parts from broad to thin. */
export interface StructureTile { x: number; z: number; step: number; group: number; tower: boolean; runs: number[]; low: number[]; high: number[]; position: Int16Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; uv: Int16Array<ArrayBuffer> | null; index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> }

export function unpackStructures(file: ArrayBuffer, decoder: Decoder): StructureTile[] {
  const size = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { step: number; tiles: Entry[] };
  const read = ([from, length]: Piece, count: number, each: number, mode: string): ArrayBuffer => { const out = new Uint8Array(count * each); decoder.decodeGltfBuffer(out, count, each, new Uint8Array(file, 4 + size + from, length), mode); return out.buffer; };
  return head.tiles.map((t) => {
    const n = t.runs.reduce((a, b) => a + b, 0), index = read(t.index, n, t.wide, 'TRIANGLES');
    return { x: t.x, z: t.z, step: 1 / head.step, group: t.group, tower: t.tower, runs: t.runs, low: t.low, high: t.high, position: new Int16Array(read(t.pos, t.corners, 8, 'ATTRIBUTES')), normal: new Int8Array(read(t.normal, t.corners, 4, 'ATTRIBUTES')), uv: t.uv ? new Int16Array(read(t.uv, t.corners, 4, 'ATTRIBUTES')) : null, index: t.wide === 4 ? new Uint32Array(index) : new Uint16Array(index) };
  });
}
