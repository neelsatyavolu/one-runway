import { describe, expect, it } from 'vitest';
import { bank, pieces } from '../src/audio/phrases.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { type Scenario, SCENARIOS } from '../src/sim/scenario.ts';
import { restore, snapshot } from '../src/sim/snapshot.ts';
import { World } from '../src/sim/world.ts';

/** A shift from the moment the player takes over. */
const shift = (minutes: number, seed = 3, over: Partial<Scenario> = {}): World => {
  const w = new World({ ...SCENARIOS[1]!, minutes: Infinity, seed, ...over }), a = new Autopilot(w);
  for (let i = 0; i < 20 * 240; i++) { w.step(); a.step(); }
  w.handOver(); while (!w.over && w.time - w.opened < minutes * 60) { w.step(); a.step(); }
  return w;
};

describe('what pilots ask for', () => {
  const w = shift(40);
  it('comes up now and then, one at a time, and earns points when seen to', () => {
    expect(w.over).toBeNull(); expect(w.requests.asked).toBeGreaterThan(2); expect(w.requests.met).toBeGreaterThan(0);
    const seen = w.events.filter((e) => e.kind === 'request'); expect(seen.length).toBeGreaterThanOrEqual(w.requests.asked - 1);
    expect(seen.every((e) => e.points >= 0)).toBe(true); expect(seen.filter((e) => e.points > 0)).toHaveLength(w.requests.met);
  });
  it('is said in words that were recorded', () => {
    const lines = w.radio.filter((l) => /passenger|fuel|slot|thanks|roger/.test(l.text)); expect(lines.length).toBeGreaterThan(5);
    for (const l of lines) for (const p of pieces(l.text, l.from, l.plane)!) if (!p.flight) expect(bank(l.from).has(p.key), p.key).toBe(true);
  });
  it('leaves a shift that nobody has taken over, and a lesson, alone', () => {
    const idle = new World(SCENARIOS[1]!), a = new Autopilot(idle); for (let i = 0; i < 20 * 600; i++) { idle.step(); a.step(); }
    expect(idle.requests.asked).toBe(0); expect(shift(8, 4, { assist: true }).requests.asked).toBe(0);
  });
  it('goes on after the shift was put away', () => {
    const a = shift(5), b = restore(structuredClone(snapshot(a)))!; expect(b.requests).toEqual(a.requests);
    for (let i = 0; i < 4000; i++) { a.step(); b.step(); } expect(b.requests).toEqual(a.requests); expect(b.score).toBe(a.score);
  });
});
describe('a clean run', () => {
  it('earns a little every five movements, and starts again after a slip', () => {
    const w = new World(SCENARIOS[1]!); for (let i = 0; i < 10; i++) w.note('landed', ['A'], 'A landed', 100);
    expect(w.score).toBe(1000 + 25 + 50); expect(w.requests.run).toBe(10); w.note('late', ['A'], 'A kept waiting', -10); expect(w.requests.run).toBe(10);
    w.note('conflict', ['A', 'B'], 'too close', -80); expect(w.requests.run).toBe(0); expect(w.requests.longest).toBe(10);
  });
  it('tells each hour of a shift without an end', () => {
    const w = shift(70), hours = w.events.filter((e) => e.kind === 'hour'); expect(hours.length).toBeGreaterThan(0); expect(hours[0]!.text).toMatch(/^\d\d:00 to \d\d:00: \d+ landed, \d+ away$/);
  });
});
