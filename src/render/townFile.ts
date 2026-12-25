// town.bin: the maps round an airport (buildings, homes, trees, cars, roads, streets) in one packed file. Tables of numbers lie column by
// column, each number as its step from the row above and split into bytes, which zips to about half of what the same lists take as JSON.
type Json = Record<string, unknown>;
/** A column: how many steps to one, whether it is told as the step from the row above, and whether it is a colour, whose three bytes stay as they are. */
interface Column { by: number; step?: boolean; colour?: boolean }
const at = (by: number): Column => ({ by, step: true }), of = (by: number): Column => ({ by });
/** Long tables: where each lies, and its columns. Those marked `near` may be put in order of place, as nothing depends on theirs. */
export const TABLES: readonly { file: string; key: string; columns: readonly Column[]; near?: readonly [number, number] }[] = [
  { file: 'homes', key: 'homes', columns: [at(1), at(1), of(1), of(1), of(1), of(1), { by: 1, colour: true }, of(1)], near: [0, 1] },
  { file: 'homes', key: 'trees', columns: [at(1), at(1)], near: [0, 1] },
  { file: 'things', key: 'trees', columns: [at(10), of(10), at(10)], near: [0, 2] },
  { file: 'things', key: 'grove', columns: [at(10), at(10), of(10), of(1)] },
  { file: 'things', key: 'wood', columns: [at(1), at(1), of(1), of(1)] },
  { file: 'things', key: 'stores', columns: [at(10), at(10), of(1), of(1), { by: 1, colour: true }] },
  { file: 'lots', key: 'cars', columns: [at(1), at(1), at(1)] }, { file: 'lots', key: 'decks', columns: [at(1), at(1), at(1), at(1)] },
];
/** Lists of things that each have an outline or a line under `p`: all of them laid end to end. A list without `key` is made of the lines themselves. */
export const OUTLINES: readonly { file: string; key?: string; bare?: boolean; columns: readonly Column[] }[] = [
  { file: 'things', key: 'buildings', columns: [at(10), at(10)] }, { file: 'things', key: 'drives', columns: [at(1), at(1)] }, { file: 'homes', key: 'blocks', columns: [at(10), at(10)] }, { file: 'lots', key: 'lots', columns: [at(10), at(10)] },
  { file: 'roads', columns: [at(10), at(10), at(100)] }, { file: 'streets', bare: true, columns: [at(1), at(1)] },
];
const PLANES = 3;

export function packTable(list: readonly number[], columns: readonly Column[]): Uint8Array {
  const wide = columns.length, rows = list.length / wide, out = new Uint8Array(rows * wide * PLANES); if (!Number.isInteger(rows)) throw new Error('a row is cut short');
  columns.forEach((c, k) => { let last = 0; for (let i = 0; i < rows; i++) {
    const v = Math.round(list[i * wide + k]! * c.by), d = c.step ? v - last : v, n = c.colour ? v : d < 0 ? -2 * d - 1 : 2 * d; last = v; if (n < 0 || n >= 1 << (8 * PLANES)) throw new Error(`${v} does not fit`);
    for (let b = 0; b < PLANES; b++) out[(k * PLANES + b) * rows + i] = (n >> (8 * b)) & 255;
  } });
  return out;
}
export function unpackTable(from: Uint8Array, columns: readonly Column[]): number[] {
  const wide = columns.length, rows = from.length / wide / PLANES, out = new Array<number>(rows * wide);
  columns.forEach((c, k) => { let last = 0; const a = k * PLANES * rows; for (let i = 0; i < rows; i++) {
    const n = from[a + i]! | (from[a + rows + i]! << 8) | (from[a + 2 * rows + i]! << 16), d = c.colour ? n : n & 1 ? -(n + 1) / 2 : n / 2, v = c.step ? last + d : d; last = v; out[i * wide + k] = v / c.by;
  } });
  return out;
}
/** The rows of a table from place to place: in strips, up one and down the next. */
export function nearby(list: readonly number[], wide: number, [x, z]: readonly [number, number]): number[] {
  const strip = (i: number) => Math.floor(list[i * wide + z]! / 60), order = Array.from({ length: list.length / wide }, (_, i) => i);
  order.sort((a, b) => strip(a) - strip(b) || (strip(a) & 1 ? -1 : 1) * (list[a * wide + x]! - list[b * wide + x]!) || a - b);
  return order.flatMap((i) => list.slice(i * wide, i * wide + wide));
}
/** Head (JSON), its length before it, then the tables. */
export function packTown(files: Json): Uint8Array {
  const town = structuredClone(files), tables: Uint8Array[] = [], lines: number[][] = [];
  for (const t of TABLES) { const f = town[t.file] as Json | undefined, list = f?.[t.key] as number[] | undefined; tables.push(packTable(list ? (t.near ? nearby(list, t.columns.length, t.near) : list) : [], t.columns)); if (list) f![t.key] = 0; }
  for (const o of OUTLINES) {
    const f = town[o.file] as unknown, all = ((o.key ? (f as Json | undefined)?.[o.key] : f) ?? []) as ({ p: number[] } | number[])[], ps = all.map((e) => (Array.isArray(e) ? e : e.p));
    lines.push(ps.map((p) => p.length / o.columns.length)); tables.push(packTable(ps.flat(), o.columns)); if (o.bare) town[o.file] = 0; else for (const e of all) delete (e as { p?: number[] }).p;
  }
  const head = new TextEncoder().encode(JSON.stringify({ town, lines, sizes: tables.map((t) => t.length) })), out = new Uint8Array(4 + head.length + tables.reduce((n, t) => n + t.length, 0));
  new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); let to = 4 + head.length; for (const t of tables) { out.set(t, to); to += t.length; }
  return out;
}
export function unpackTown(file: ArrayBuffer): Json {
  const size = new DataView(file).getUint32(0, true), { town, lines, sizes } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { town: Json; lines: number[][]; sizes: number[] };
  let from = 4 + size, k = 0; const next = (): Uint8Array => { const n = sizes[k++]!, a = new Uint8Array(file, from, n); from += n; return a; };
  for (const t of TABLES) { const list = unpackTable(next(), t.columns), f = town[t.file] as Json | undefined; if (f?.[t.key] === 0) f[t.key] = list; }
  OUTLINES.forEach((o, i) => {
    const all = unpackTable(next(), o.columns); let a = 0; const ps = lines[i]!.map((n) => all.slice(a, (a += n * o.columns.length)));
    if (o.bare) town[o.file] = ps; else { const f = town[o.file] as unknown; (((o.key ? (f as Json | undefined)?.[o.key] : f) ?? []) as { p: number[] }[]).forEach((e, j) => { e.p = ps[j]!; }); }
  });
  return town;
}
