// San Francisco's raised roads: the decks come with the buildings, and the game draws only what they leave out.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Road, midline, undecked } from '../src/render/roads.ts';

const roads = JSON.parse(readFileSync('public/world-sfo/roads.json', 'utf8')) as Road[], decked = roads.filter((r) => r.s);
const long = (p: readonly number[]): number => { let s = 0; for (let i = 3; i < p.length; i += 3) s += Math.hypot(p[i]! - p[i - 3]!, p[i + 1]! - p[i - 2]!); return s; };
describe('roads on surveyed decks', () => {
  it('leaves a road without decks as it is', () => { const r: Road = { p: [0, 0, 0, 9, 0, 0], n: 1, one: true, v: 9 }; expect(undecked(r)).toEqual([r]); });
  it('cuts the decks out, at the start, in the middle and at the end', () => {
    const r: Road = { p: [0, 1, 2, 3, 4, 5].flatMap((x) => [x * 10, 0, 0]), n: 1, one: true, v: 9, s: [0, 1, 3, 5] }; expect(undecked(r).map((q) => q.p.filter((_, i) => i % 3 === 0))).toEqual([[10, 20, 30]]);
    expect(undecked({ ...r, s: [2, 3] }).map((q) => q.p.filter((_, i) => i % 3 === 0))).toEqual([[0, 10, 20], [30, 40, 50]]); expect(undecked({ ...r, s: [0, 5] })).toEqual([]);
  });
  it('has decks for the roads round the terminals, in order and within the road', () => {
    expect(decked.length).toBeGreaterThan(30);
    for (const r of decked) { const s = r.s!; expect(s.length % 2).toBe(0); for (let i = 1; i < s.length; i++) expect(s[i]!).toBeGreaterThan(s[i - 1]!); expect(s.at(-1)!).toBeLessThan(r.p.length / 3); expect(undecked(r).reduce((n, q) => n + long(q.p), 0)).toBeLessThan(long(r.p)); }
  });
  it('never makes a car climb a step', () => { for (const r of decked) { const m = midline(r); for (let i = 1; i < m.length; i++) expect(Math.abs(m[i]![2] - m[i - 1]![2]) / Math.max(1, Math.hypot(m[i]![0] - m[i - 1]![0], m[i]![1] - m[i - 1]![1]))).toBeLessThan(0.3); } });
});
