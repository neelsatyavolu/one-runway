import { expect, it } from 'vitest';
import { Pace, ratioAt, STEPS } from '../src/render/pace.ts';
const run = (fps: number, seconds: number, p = new Pace()) => { let n = 0; for (let t = 0; t < seconds; t += 1 / fps) n += p.feed(1 / fps); return n; };
it('leaves a fast computer alone, whatever its screen', () => { for (const fps of [50, 60, 120]) expect(run(fps, 60)).toBe(0); });
it('steps down on a slow one, and quickly on a very slow one', () => { expect(run(40, 5)).toBe(1); expect(run(12, 5)).toBe(2); expect(run(2, 12)).toBeGreaterThan(1); expect(run(0.7, 14)).toBeGreaterThan(0); });
it('forgives a hiccup and a tab that was away', () => { const p = new Pace(); expect(run(60, 6, p)).toBe(0); expect(p.feed(40)).toBe(0); expect(run(60, 6, p)).toBe(0); });
it('every step draws less than the one before, on sharp and on ordinary screens', () => { for (const device of [1, 1.25, 2, 3]) for (let i = 1; i < STEPS.length; i++) expect(ratioAt(i, device) * STEPS[i]!.detail).toBeLessThan(ratioAt(i - 1, device) * STEPS[i - 1]!.detail); expect(ratioAt(0, 1)).toBe(1); expect(ratioAt(0, 3)).toBe(2); expect(ratioAt(4, 1)).toBeLessThan(0.6); });
/** Plays on a machine that draws a frame in `cost(rung)` seconds; tells the rungs it went through. */
const play = (cost: (rung: number, t: number) => number, seconds: number): number[] => { const p = new Pace(), seen = [0]; let r = 0; for (let t = 0; t < seconds;) { const dt = Math.max(1 / 60, cost(r, t)); t += dt; const to = Math.min(STEPS.length - 1, Math.max(0, r + p.feed(dt, r > 0))); if (to !== r) { r = to; seen.push(r); } } return seen; };
it('comes back up when the machine is free again', () => { const seen = play((_, t) => (t > 20 && t < 35 ? 0.04 : 0.008), 240); expect(Math.max(...seen)).toBeGreaterThan(0); expect(seen.at(-1)).toBe(0); });
it('tries ever more rarely what proved too much', () => { const seen = play((r) => (r < 2 ? 0.03 : 0.012), 1800); expect(seen.slice(0, 3)).toEqual([0, 1, 2]); expect(seen.length).toBeLessThan(14); });
