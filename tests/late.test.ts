import { describe, expect, it } from 'vitest';
import { Late } from '../src/audio/late.ts';

const run = (l: Late, far: number, until: number) => { let got = { n: 0, reverse: 0 }; for (let i = 0; i <= until * 60; i++) { const t = i / 60; got = l.hear('A', t, { n: t >= 1 ? 1 : 0, reverse: 0 }, far); } return got.n; };
describe('sound that has to travel', () => {
  it('is heard at once close by, and seconds later across the field', () => {
    expect(run(new Late(), 10, 1.3)).toBeCloseTo(1); expect(run(new Late(), 1020, 3.5)).toBeCloseTo(0); expect(run(new Late(), 1020, 4.3)).toBeCloseTo(1);
  });
  it('never waits longer than it remembers', () => { expect(run(new Late(), 90000, 7)).toBeCloseTo(1); });
  it('starts afresh when the clock goes back, and forgets planes that left', () => {
    const l = new Late(); run(l, 1020, 6); expect(l.hear('A', 2, { n: 0.4, reverse: 0 }, 1020).n).toBe(0.4);
    l.keep(new Set()); expect(l.hear('A', 9, { n: 0.7, reverse: 0 }, 1020).n).toBe(0.7);
  });
});
