import { describe, expect, it } from 'vitest';
import { WAYS } from '../src/sim/approach.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { FLOWS } from '../src/sim/network.ts';
import { OPEN, openShift, scenarioOf } from '../src/sim/scenario.ts';
import { restore, snapshot } from '../src/sim/snapshot.ts';
import { dayOf, flowAt, kindOf, outlook, skyAt } from '../src/sim/weather.ts';
import { STEP, World } from '../src/sim/world.ts';
import { sensible } from '../src/store.ts';

const H = 3600, seedFor = (id: string): number => { for (let s = 1; s < 60; s++) if (dayOf(s, 8 * H).id === id) return s; throw new Error(id); };
const run = (w: World, seconds: number, each: () => void = () => {}): void => { const a = new Autopilot(w); for (let i = 0; i < seconds / STEP; i++) { w.step(); a.step(); each(); } };

describe('weather', () => {
  it('moves without jumps, day after day, and never repeats a day at once', () => {
    for (let seed = 0; seed < 12; seed++) {
      let was = skyAt(seed, 0);
      for (let t = 120; t < 4 * 86400; t += 120) { const s = skyAt(seed, t); for (const k of ['cloud', 'fog', 'rain', 'gust'] as const) { expect(Math.abs(s[k] - was[k])).toBeLessThan(0.05); expect(s[k]).toBeGreaterThanOrEqual(0); expect(s[k]).toBeLessThanOrEqual(1); } expect(s.wind).toBeGreaterThanOrEqual(0); was = s; }
      for (let d = 0; d < 9; d++) expect(dayOf(seed, d * 86400).id).not.toBe(dayOf(seed, (d + 1) * 86400).id);
    }
  });
  it('only ever asks for ways the airport can work', () => { for (let seed = 0; seed < 12; seed++) for (let t = 0; t < 86400; t += 900) expect(FLOWS[flowAt(seed, t)]).toBeDefined(); });
  it('stays as it is in a timed shift', () => {
    const s = scenarioOf('bay-breeze'), w = new World(s, 1), was = JSON.stringify(w.sky); run(w, 300);
    expect(JSON.stringify(w.sky)).toBe(was); expect(w.wet).toBe(0); expect(w.headwind).toBeCloseTo(s.wind * 0.514444); expect(outlook(w)).toBeNull();
  });
  it('says what comes next', () => { const w = new World({ ...openShift(OPEN), start: 8.5 * H }, seedFor('front')); expect(outlook(w)).toMatch(/^Runway 09 from about 09:4/); });
  it('wets the runway, so that planes need longer to stop, and dries it again', () => {
    const w = new World({ ...openShift({ ...OPEN, sky: 'clear' }), parked: 0 }, 1), p = w.newPlane('SWA1', 'SWA', 'b738', true, '112', 0); w.addArrival(p, WAYS['27']![0]!);
    const dry = w.exits(p).map((e) => e.id); w.wet = 1; const wet = w.exits(p).map((e) => e.id);
    expect(wet.length).toBeLessThan(dry.length); expect(dry).toEqual(expect.arrayContaining(wet));
  });
  it('brings rain and a turn of the runway with a front, tells of both ahead, and carries on', () => {
    const w = new World({ ...openShift(OPEN), start: 9.4 * H, lives: Infinity }, seedFor('front')); expect(w.flowName).toBe('27'); let most = 0; run(w, 40 * 60, () => { most = Math.max(most, w.wet); });
    expect(w.flowName).toBe('09'); expect(most).toBeGreaterThan(0.3); expect(kindOf(w.sky)).toMatch(/rain/); expect(w.over).toBeNull();
    const said = w.events.filter((e) => e.kind === 'sky' || e.kind === 'switch').map((e) => e.text).join('; '); expect(said).toContain('The wind is turning'); expect(said).toContain('Runway 09 is open');
    const landed = w.stats.landed; run(w, 15 * 60); expect(w.stats.landed).toBeGreaterThan(landed);
  }, 60000);
  it('is carried over by a saved shift', () => {
    const w = new World({ ...openShift(OPEN), start: 11 * H }, seedFor('front')); run(w, 200); const r = restore(structuredClone(snapshot(w)))!;
    expect(r.sky).toEqual(w.sky); expect(r.wet).toBeCloseTo(w.wet); expect(r.skySeed).toBe(w.skySeed); run(r, 60); expect(kindOf(r.sky)).toMatch(/rain/);
  });
  it('is offered once to those who had a clear sky picked, and then left to them', () => {
    const open = { traffic: 'steady', sky: 'clear', hour: 'night' }; expect(sensible({ open }).open).toEqual({ ...open, sky: 'changing' }); expect(sensible({ open, met: true }).open).toEqual(open); expect(sensible({ open: { ...open, sky: 'fog' } }).open.sky).toBe('fog');
  });
});
