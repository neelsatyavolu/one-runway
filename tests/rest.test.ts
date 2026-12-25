import { describe, expect, it } from 'vitest';
import { Rest } from '../src/render/rest.ts';
const run = (r: Rest, n: number, paused = true, state: number[] = [1, 2]) => Array.from({ length: n }, () => r.idle(paused, state)).filter((x) => !x).length;
describe('resting while paused', () => {
  it('always draws while the game runs', () => { expect(run(new Rest(), 400, false)).toBe(400); });
  it('settles, then draws one in eight of the few frames it is asked for', () => { const r = new Rest(); run(r, 120); expect(run(r, 600)).toBe(75); expect(r.still).toBe(true); r.wake(); expect(r.still).toBe(false); });
  it('draws again at once when the camera moves or something wakes it', () => { const r = new Rest(); run(r, 200); expect(r.idle(true, [1, 3])).toBe(false); run(r, 200, true, [1, 3]); r.wake(); expect(r.idle(true, [1, 3])).toBe(false); });
});
