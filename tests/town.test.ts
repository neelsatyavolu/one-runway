import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { nearby, packTable, TABLES, unpackTable, unpackTown } from '../src/render/townFile.ts';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>;
for (const w of ['world', 'world-sfo']) it(`keeps every number of the maps of ${w} in its packed file`, () => {
  const packed = gunzipSync(readFileSync(`public/${w}/town.bin`)), town = unpackTown(new Uint8Array(packed).buffer) as Record<string, unknown>;
  for (const n of ['things', 'homes', 'lots', 'roads', 'streets', 'hedges', 'rails']) {
    if (!existsSync(`public/${w}/${n}.json`)) { expect(town[n]).toBeUndefined(); continue; }
    const want = json(`public/${w}/${n}.json`); for (const t of TABLES) if (t.file === n && t.near) want[t.key] = nearby(want[t.key] as number[], t.columns.length, t.near);
    expect(JSON.stringify(sorted(town[n])) === JSON.stringify(sorted(want)), `${n}: run tools/town.mjs`).toBe(true);
  }
});
/** The same whatever order its keys were written in. */
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
it('puts rows in order of place without losing one', () => {
  const rows = [5, 1, 900, 2, 3, 3, 700, 4, 12, 5], near = nearby(rows, 2, [0, 1]), pairs = (l: number[]) => l.flatMap((_, i) => (i % 2 ? [] : [`${l[i]} ${l[i + 1]}`])).sort();
  expect(pairs(near)).toEqual(pairs(rows)); expect(near).not.toEqual(rows);
});
it('refuses what would not come back whole', () => {
  const c = [{ by: 10, step: true }, { by: 1, colour: true }]; expect(unpackTable(packTable([-3.5, 0xffeedd, 9999.9, 1], c), c)).toEqual([-3.5, 0xffeedd, 9999.9, 1]);
  expect(() => packTable([1, 2, 3], c)).toThrow('cut short'); expect(() => packTable([1, 1 << 24], c)).toThrow('does not fit');
});
