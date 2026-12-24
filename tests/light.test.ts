import { describe, expect, it } from 'vitest';
import { isSmall } from '../src/render/card.ts';
import { sparse } from '../src/render/land.ts';
import { type P3, thinned } from '../src/render/roads.ts';

describe('the light version', () => {
  it('knows small graphics by name', () => {
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11)', 'Intel(R) HD Graphics, or similar', 'Intel(R) Iris(TM) Plus Graphics 640', 'AMD Radeon R5 Graphics', 'AMD Radeon(TM) Vega 8 Graphics', 'NVIDIA GeForce MX150', 'Mali-G52', 'Adreno (TM) 610']) expect(isSmall(n), n).toBe(true);
    for (const n of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)', 'NVIDIA GeForce RTX 3060', 'NVIDIA GeForce GTX 980, or similar', 'AMD Radeon RX 6600', 'Radeon R9 200 Series, or similar', 'Adreno (TM) 740', 'Apple GPU']) expect(isSmall(n), n).toBe(false);
  });
  it('keeps every line of the land near the airport, both ends, and no two gaps in a row', () => {
    const at = Array.from({ length: 101 }, (_, i) => (i - 50) * 100), kept = sparse(at, -1000, 2000);
    for (let i = 40; i <= 60; i++) expect(kept).toContain(i);
    expect([kept[0], kept.at(-1)]).toEqual([0, 100]); expect(kept.length).toBeLessThan(70); for (let k = 1; k < kept.length; k++) expect(kept[k]! - kept[k - 1]!).toBeLessThanOrEqual(2);
  });
  it('drops road points only where the road is straight and even', () => {
    const line = Array.from({ length: 60 }, (_, i): P3 => (i < 30 ? [i * 6, 0, 0] : [174 + Math.sin((i - 29) / 12) * 72, 72 - Math.cos((i - 29) / 12) * 72, 0])), hill = (p: P3) => [Math.max(0, 3 - Math.abs(p[0] - 60) * 0.1)], out = thinned(line, hill);
    expect(out[0]).toBe(line[0]); expect(out.at(-1)).toBe(line.at(-1)); expect(out.length).toBeLessThan(line.length * 0.8);
    for (const p of line) { // no left-out point is more than a hand's breadth from what is drawn
      let off = Infinity; for (let i = 1; i < out.length; i++) { const a = out[i - 1]!, b = out[i]!, dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); off = Math.min(off, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) + Math.abs(hill(a)[0]! + (hill(b)[0]! - hill(a)[0]!) * t - hill(p)[0]!)); }
      expect(off).toBeLessThan(0.12);
    }
  });
});
