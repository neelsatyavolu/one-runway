// San Francisco's painted lines: what the packer wrote comes out as triangles that cover each shape and nothing else.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpackPaint } from '../src/render/paintFile.ts';

describe("San Francisco's paint", () => {
  const b = gunzipSync(readFileSync('public/world-sfo/paint.bin')), seen: { x: number; z: number; off: number }[] = [];
  const m = unpackPaint(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, (x, z, want, got) => { if (Math.abs(got - want) > 0.05 + want * 0.02) seen.push({ x: Math.round(x), z: Math.round(z), off: Math.round((got - want) * 10) / 10 }); });
  it('fills every shape and no more', () => expect(seen).toEqual([]));
  it('keeps every tile within reach of its middle', () => { for (const t of m.tiles) for (let i = t.close[0]; i < t.close[0] + t.close[1]; i += 97) { const v = m.index[i]! * 3; expect(Math.hypot(m.corners[v]! - t.x, m.corners[v + 2]! - t.z)).toBeLessThan(400); } });
});
