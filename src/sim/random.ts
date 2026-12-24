/** Seeded randomness: the same seed always gives the same shift. */
export class Random {
  private a: number;
  constructor(seed: number) { this.a = seed >>> 0; }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Draws for something extra, after which the main sequence goes on as if nothing had been drawn. */
  aside(what: () => void): void { const keep = this.a; this.a = (keep ^ 0x5bd1e995) >>> 0; what(); this.a = keep; }
  between(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
  int(lo: number, hi: number): number { return Math.floor(this.between(lo, hi + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]!; }
  weighted<T>(list: readonly (readonly [T, number])[]): T {
    let r = this.next() * list.reduce((s, [, w]) => s + w, 0);
    for (const [v, w] of list) { r -= w; if (r <= 0) return v; }
    return list[list.length - 1]![0];
  }
}
