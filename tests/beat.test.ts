import { describe, expect, it } from 'vitest';
import { Beat } from '../src/beat.ts';

/** Frames drawn in two seconds on a screen of `hz`, with its beat a little off. */
const drawn = (hz: number, brisk: number, asleep = false, set: (b: Beat) => void = () => {}): number => { const b = new Beat(); set(b); let n = 0; for (let i = 0; i < hz * 2; i++) if (b.due((i * 1000) / hz + (i % 3) * 0.3, brisk, asleep)) n++; return n / 2; };
describe('how often it draws', () => {
  it('is 60 a second on a fast screen, evenly', () => { expect(drawn(120, 500)).toBeCloseTo(60, 0); expect(drawn(60, 500)).toBeCloseTo(60, 0); expect(drawn(240, 500)).toBeLessThanOrEqual(80); });
  it('leaves screens of 75 and 90 alone', () => { expect(drawn(75, 500)).toBeCloseTo(75, 0); expect(drawn(90, 500)).toBeCloseTo(90, 0); });
  it('is half that where little moves', () => { expect(drawn(60, 20)).toBeCloseTo(30, 0); expect(drawn(120, 20)).toBeCloseTo(30, 0); });
  it('is next to nothing where nothing changes', () => { expect(drawn(60, 0, true)).toBeLessThanOrEqual(5); });
  it('draws every frame when asked to, but not while asleep', () => { expect(drawn(120, 20, false, (b) => { b.free = true; })).toBe(120); expect(drawn(120, 0, true, (b) => { b.free = true; })).toBeLessThanOrEqual(5); });
  it('keeps every frame while the player drags, when asked to', () => { expect(drawn(120, 500, false, (b) => { b.free = true; b.wake(5000); })).toBe(120); });
  it('is at full speed at once when the player does something', () => {
    const b = new Beat(); expect(b.due(0, 0, true)).toBe(true); expect(b.due(17, 0, true)).toBe(false);
    b.wake(20); expect(b.due(33, 0, true)).toBe(true); expect(b.due(50, 0, true)).toBe(true); expect(b.due(700, 0, true)).toBe(true); expect(b.due(717, 0, true)).toBe(false);
  });
});
