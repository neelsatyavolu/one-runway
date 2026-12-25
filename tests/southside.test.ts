// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PLAN, ROUND, Southside } from '../src/render/southside.ts';
import { typeOf } from '../src/sim/aircraft.ts';
import type { Plane } from '../src/sim/plane.ts';
import type { World } from '../src/sim/world.ts';

const closed = (JSON.parse(readFileSync('data/katl/network.json', 'utf8')) as { closed: { id: string; stop: [number, number]; heading: number }[] }).closed;
const fleet = (): Plane[] => Southside.gates.map((id, i) => { const s = closed.find((c) => c.id === id)!; return { x: s.stop[0], z: s.stop[1], h: s.heading, type: typeOf(['b712', 'a321', 'b739', 'b763'][i % 4]!), alt: 0, v: 0, phase: 'parked' } as unknown as Plane; });
const at = (time: number, end: string): World => ({ time, flow: { depart: [end] } }) as unknown as World;
const middle = (p: Plane): [number, number] => [p.x - Math.cos(p.h) * p.type.length * 0.4, p.z - Math.sin(p.h) * p.type.length * 0.4];

describe('the planes on the southern runways', () => {
  for (const end of ['26L', '08R']) {
    it(`never meet, jump or cross in front of a take-off, ${end}`, () => {
      const planes = fleet(), south = new Southside(planes); let least = Infinity, jump = 0, turn = 0, went = 0;
      let was = planes.map((p) => ({ ...p }));
      for (let t = 0; t < ROUND * 2; t++) {
        south.update(at(t, end)); const up = planes.filter((p) => p.x > -1e5);
        for (const p of up) for (const q of up) if (p !== q && (p.v > 0 || q.v > 0) && Math.abs(p.alt - q.alt) < 60) { const [a, b] = [middle(p), middle(q)]; least = Math.min(least, Math.hypot(a[0] - b[0], a[1] - b[1])); }
        const rolling = planes.filter((p) => p.phase === 'roll' || (p.phase === 'climb' && p.alt < 60)); if (rolling.length) for (const p of planes) if (p.phase === 'taxiIn') expect(p.z > 1600 && p.z < 1700, `${t}`).toBe(false);
        planes.forEach((p, i) => { const o = was[i]!; if (p.phase === 'roll' && o.phase !== 'roll') went++; if (t && p.x > -1e5 && o.x > -1e5) { jump = Math.max(jump, Math.hypot(p.x - o.x, p.z - o.z) - Math.max(p.v, o.v)); if (p.alt < 1) turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(p.h - o.h), Math.cos(p.h - o.h)))); } });
        was = planes.map((p) => ({ ...p }));
      }
      expect(least).toBeGreaterThan(75); expect(went).toBeGreaterThan(18); expect(jump).toBeLessThan(1.5); expect(turn).toBeLessThan(0.2);
    });
  }
  it('go the right way at once in a new shift, or after a jump in a replay', () => {
    const planes = fleet(), south = new Southside(planes), ways = (from: number, end: string): Set<number> => { const out = new Set<number>(); for (let t = from; t < from + ROUND; t++) { south.update(at(t, end)); for (const p of planes) if (p.phase === 'roll') out.add(Math.sign(Math.cos(p.h))); } return out; };
    ways(0, '26L'); south.begin(); expect([...ways(ROUND, '08R')]).toEqual([1]);
    expect([...ways(200, '26L')]).toEqual([-1]);
  });
  it('finish their round when the wind turns, and then go the other way', () => {
    const planes = fleet(), south = new Southside(planes); let first = 0, least = Infinity;
    for (let t = 0; t < ROUND * 4; t++) {
      south.update(at(t, t < 700 ? '26L' : '08R')); for (const p of planes) if (p.phase === 'roll' && Math.cos(p.h) > 0 && !first) first = t;
      for (const p of planes) for (const q of planes) if (p !== q && p.x > -1e5 && q.x > -1e5 && p.v > 0 && Math.abs(p.alt - q.alt) < 60) { const [a, b] = [middle(p), middle(q)]; least = Math.min(least, Math.hypot(a[0] - b[0], a[1] - b[1])); }
    }
    expect(first).toBeGreaterThan(700); expect(first).toBeLessThan(ROUND * 3); expect(least).toBeGreaterThan(60); expect(PLAN.order.length).toBe(10);
  });
});
