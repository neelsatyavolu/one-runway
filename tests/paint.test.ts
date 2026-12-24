// San Francisco's painted lines: what the packer wrote comes out as triangles that cover each shape and nothing else.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpackPaint } from '../src/render/paintFile.ts';

describe("San Francisco's paint", () => {
  for (const file of ['paint.bin', 'paint.small.bin']) describe(file, () => {
  const b = gunzipSync(readFileSync(`public/world-sfo/${file}`)), seen: { x: number; z: number; off: number }[] = [];
  const m = unpackPaint(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, (x, z, want, got) => { if (Math.abs(got - want) > 0.05 + want * 0.02) seen.push({ x: Math.round(x), z: Math.round(z), off: Math.round((got - want) * 10) / 10 }); });
  it('fills every shape and no more', () => expect(seen).toEqual([]));
  it('keeps every tile within reach of its middle', () => { for (const t of m.tiles) for (let i = t.close[0]; i < t.close[0] + t.close[1]; i += 97) { const v = m.index[i]! * 3; expect(Math.hypot(m.corners[v]! - t.x, m.corners[v + 2]! - t.z)).toBeLessThan(400); } });
  it('grows every shape outwards', () => {
    const wide = (k: number): number => { const [a, b, c] = [0, 1, 2].map((j) => { const v = m.index[k + j]!; return [m.corners[v * 3]! + m.out[v * 2]! * 0.002, m.corners[v * 3 + 2]! + m.out[v * 2 + 1]! * 0.002] as const; }); return -((b![0] - a![0]) * (c![1] - a![1]) - (b![1] - a![1]) * (c![0] - a![0])) / 2; }; // each side out by a tenth of a metre
    for (const t of m.tiles) { let was = 0, now = 0; const [from, n] = t.close; for (let k = from; k < from + n; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => m.index[k + j]! * 3); was += -((m.corners[b!]! - m.corners[a!]!) * (m.corners[c! + 2]! - m.corners[a! + 2]!) - (m.corners[b! + 2]! - m.corners[a! + 2]!) * (m.corners[c!]! - m.corners[a!]!)) / 2; now += wide(k); } if (n) expect(now).toBeGreaterThan(was * 1.05); }
  });
  it('lays the service roads under the paint', () => expect(m.tiles.reduce((s, t) => s + t.road[1], 0)).toBeGreaterThan(1000));
  });
  it('looks the same from afar whichever file it came from', () => {
    const [all, small] = ['paint.bin', 'paint.small.bin'].map((f) => { const b = gunzipSync(readFileSync(`public/world-sfo/${f}`)), m = unpackPaint(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); return m.tiles.map((t) => [t.x, t.z, ...[t.road, t.afar].map(([from, n]) => Array.from(m.index.slice(from, from + n), (v) => [...m.corners.slice(v * 3, v * 3 + 3)].join()).join(' '))]); });
    expect(small).toEqual(all);
  });
});
