// San Francisco's buildings: what the packer writes, the game reads back to the last number.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { joinTiles, type StructureTile, unpackStructures } from '../src/render/structuresFile.ts';
import { packStructures, part } from '../tools/flightline/packing.ts';

/** Boxes at odd places, and now and then a corner anywhere at all. */
function tile(group: number, boxes: number): StructureTile {
  let seed = 7 + group; const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n, position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  for (let b = 0; b < boxes; b++) {
    const x = next(65000) - 32500, y = next(900), z = next(65000) - 32500, first = position.length / 4, [w, h, d] = [next(200), next(200), next(200)];
    for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] as const) { position.push(x + i * w, y + j * h, z + k * d, next(12)); normal.push(...(next(9) ? [0, -127, 0, 0] : [next(255) - 127, next(255) - 127, next(255) - 127, 0])); uv.push(next(65535) - 32767, next(5) * 100 - 200); }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3, first, first + 3, first + 4, first, first + 4, first + 5);
  }
  return { x: 12, z: -90, step: 1 / 32, group, tower: group === 2, runs: [index.length, 0, 0, 0], low: [0, 0, 0], high: [1, 2, 3], position: new Int16Array(position), normal: new Int8Array(normal), uv: group ? new Int16Array(uv) : null, index: position.length / 4 > 65535 ? new Uint32Array(index) : new Uint16Array(index) };
}
describe("San Francisco's buildings", () => {
  it('come back as they were packed', () => { const all = [tile(0, 300), tile(1, 11000), tile(2, 1)]; expect(unpackStructures(packStructures(all, 32).buffer)).toEqual(all); });
  it('are whole again once their thin parts are put with the broad ones', () => {
    const all = [tile(1, 40), tile(2, 3)].map((t) => ({ ...t, runs: [60, 0, t.index.length - 60, 0].map((r) => Math.max(r, 0)) })).map((t) => (t.index.length < 60 ? { ...t, runs: [0, 0, t.index.length, 0] } : t)), half = (thin: boolean) => all.map((t) => part(t, thin));
    const shown = (t: StructureTile) => Array.from(t.index, (v) => [...t.position.slice(v * 4, v * 4 + 4), ...t.normal.slice(v * 4, v * 4 + 4), ...t.uv!.slice(v * 2, v * 2 + 2)].join()), got = joinTiles(half(false), half(true));
    expect(got.map((t) => t.runs)).toEqual(all.map((t) => t.runs)); expect(got.map(shown)).toEqual(all.map(shown)); expect(() => joinTiles(half(false), half(true).slice(1))).toThrow();
  });
  it('are all in the file, and it ends where it should', () => {
    const read = (n: string) => { const b = gunzipSync(readFileSync(`public/world-sfo/${n}.bin`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; }, file = read('buildings'), broad = unpackStructures(file), tiles = joinTiles(broad, unpackStructures(read('buildings.fine'))); expect(tiles.length).toBeGreaterThan(100);
    for (const [i, t] of tiles.entries()) { expect(broad[i]!.runs.slice(2)).toEqual([0, 0]); expect(t.runs.slice(0, 2)).toEqual(broad[i]!.runs.slice(0, 2)); expect(t.index.length).toBe(t.runs.reduce((a, b) => a + b, 0)); }
    for (const t of tiles) { let top = 0; for (const v of t.index) top = Math.max(top, v); expect(top).toBe(t.position.length / 4 - 1); }
    expect(() => unpackStructures(file.slice(0, -9))).toThrow();
  });
});
