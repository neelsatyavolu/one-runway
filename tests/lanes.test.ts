import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Driver, type Lane, lanesOf, poseOf, poseOn } from '../src/render/lanes.ts';
import { Traffic } from '../src/render/traffic.ts';
import type { Road } from '../src/render/roads.ts';

const turn = (a: { dx: number; dz: number }, b: { dx: number; dz: number }) => Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz)), unseen = () => false;
/** Pairs of cars that stand in each other. */
function overlaps(cars: readonly Driver[]): number {
  const cells = new Map<string, { x: number; y: number; z: number }[]>(); let hit = 0;
  for (const c of cars) { const p = poseOf(c), k = `${Math.floor(p.x / 20)} ${Math.floor(p.z / 20)}`, l = cells.get(k) ?? []; for (const q of l) if (Math.abs(q.y - p.y) < 2 && Math.abs((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) < 4.4 && Math.abs((q.z - p.z) * p.dx - (q.x - p.x) * p.dz) < 1.7) hit++; l.push(p); cells.set(k, l); }
  return hit;
}
describe.each(['world', 'world-sfo', 'world-atl'])('traffic in %s', (name) => {
  const roads = JSON.parse(readFileSync(`public/${name}/roads.json`, 'utf8')) as Road[], fill = () => { const lanes = lanesOf(roads, () => 0), t = new Traffic(lanes), cars: Driver[] = []; for (const lane of lanes) for (let s = 20; s < lane.length; s += 130) cars.push(t.add(lane, s, 4.8)); return { t, cars, lanes }; };
  it('drives on from road to road without a jump', () => {
    const { t, cars } = fill(), DT = 1 / 30, was = cars.map(poseOf); let left = 0, changed = 0, sharp = 0, most = 0;
    for (let k = 0; k < 900; k++) { const on = cars.map((c) => c.lane), going = cars.map((c) => c.next), at = cars.map((c) => c.s), gone = cars.map((c) => c.away), fast = cars.map((c) => c.v); t.step(DT, unseen); cars.forEach((c, i) => {
      const now = poseOf(c); if (c.away || gone[i] || (c.lane === on[i] ? c.s < at[i]! : !going[i] || c.lane !== going[i]!.to)) left++; else { if (c.lane !== on[i]) changed++; most = Math.max(most, Math.hypot(now.x - was[i]!.x, now.y - was[i]!.y, now.z - was[i]!.z) - Math.max(c.v, fast[i]!) * DT * 1.6); if (turn(was[i]!, now) > 0.45) sharp++; } was[i] = now;
    }); }
    expect(most).toBeLessThan(0.3); expect(sharp).toBe(0); expect(changed).toBeGreaterThan(left * 0.7);
  }, 30000);
  it.each([['nowhere', unseen], ['at the terminals', (x: number, _y: number, z: number) => Math.hypot(x - 1100, z - 600) < 1500]] as const)('keeps cars in line, on the move and well spread for hours, with the camera %s', (where, seen) => {
    const { t, cars, lanes } = fill(), central = () => cars.filter((c) => { const p = poseOf(c); return !c.away && Math.hypot(p.x - 1100, p.z - 600) < 1500; }).length, middle = (l: Lane) => { let n = 0; for (let s = 5; s < l.length; s += 10) { const p = poseOn(l, s); if (Math.hypot(p.x - 1100, p.z - 600) < 1500) n++; } return n * 10; }, first = (cars.length * lanes.reduce((n, l) => n + middle(l), 0)) / lanes.reduce((n, l) => n + l.length, 0); // as many as belong there by the length of its roads
    let hit = 0, stood = 0, most = 0, fewest = Infinity;
    for (let k = 0; k < 12; k++) {
      for (let i = 0; i < 3000; i++) t.step(0.2, seen); const now = central(); most = Math.max(most, now); fewest = Math.min(fewest, now); hit += overlaps(cars.filter((c) => !c.away)); stood += cars.filter((c) => c.v < 0.5).length;
      for (const l of lanes) for (let i = 1; i < l.on.length; i++) if (l.on[i]!.s > l.on[i - 1]!.s) throw new Error('out of order');
      expect(lanes.reduce((n, l) => n + l.on.length, 0) + cars.filter((c) => c.away).length).toBe(cars.length);
    }
    if (process.env.SHOW) process.stderr.write(`${name} seen ${where} cars ${cars.length} overlapping ${(hit / 12).toFixed(0)} standing ${(stood / 12).toFixed(0)} near the terminals ${first.toFixed(0)} then ${fewest} to ${most} away ${cars.filter((c) => c.away).length}\n`);
    expect(hit / 12).toBeLessThan(cars.length * 0.015); expect(stood / 12).toBeLessThan(cars.length * 0.05); expect(most).toBeLessThan(first * 2.2 + 20); expect(fewest).toBeGreaterThan(first * 0.6 - 20);
  }, 60000);
  it('takes a long pause in its stride', () => { const { t, cars } = fill(); for (let k = 0; k < 20; k++) t.step(60, unseen); for (const c of cars) if (c.from) expect(Math.hypot(c.from.x, c.from.z)).toBeLessThan(20); });
  it('a lane goes on from its end wherever a road goes on there', () => {
    for (const l of lanesOf(roads, () => 0)) for (const f of l.ends) { const a = poseOn(l, l.length), b = poseOn(f.to, f.s); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(8); expect(a.dx * b.dx + a.dz * b.dz).toBeGreaterThan(0.3); }
  });
});
