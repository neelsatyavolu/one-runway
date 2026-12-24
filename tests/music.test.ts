import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLEAR, TRACKS, Turn, shuffled } from '../src/audio/music.ts';

describe('background music', () => {
  it('goes the moment somebody speaks and returns once the frequency has been clear for a while', () => {
    const m = new Turn();
    expect(m.heard(0, false)).toBe(true);
    expect(m.heard(10, true)).toBe(false);
    expect(m.heard(14, true)).toBe(false);
    expect(m.heard(14 + CLEAR - 0.1, false)).toBe(false);
    expect(m.heard(14 + CLEAR + 0.01, false)).toBe(true);
  });
  it('stays away between a call and its answer', () => {
    const m = new Turn(); let back = 0;
    for (let t = 0; t < 10; t += 0.1) if (m.heard(t, t % 3 < 2) && t > 0) back++; // a second's pause in every three
    expect(back).toBe(0);
  });
  it('plays every track before any comes again, and none twice in a row', () => {
    for (const last of TRACKS) for (let i = 0; i < 40; i++) {
      const q = shuffled(last); expect(new Set(q).size).toBe(TRACKS.length); expect(q[0]).not.toBe(last);
    }
  });
  it('has a file of modest size for every track, and no others', () => {
    expect(readdirSync('public/music').sort()).toEqual(TRACKS.map((k) => `${k}.mp3`).sort());
    for (const k of TRACKS) { expect(existsSync(`public/music/${k}.mp3`)).toBe(true); expect(statSync(`public/music/${k}.mp3`).size).toBeLessThan(2.5e6); }
  });
});
