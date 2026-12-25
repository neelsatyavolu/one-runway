import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Driver, drive, lanesOf, poseOf, poseOn } from '../src/render/lanes.ts';
import type { Road } from '../src/render/roads.ts';

const turn = (a: { dx: number; dz: number }, b: { dx: number; dz: number }) => Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
describe.each(['world', 'world-sfo', 'world-atl'])('traffic in %s', (name) => {
  const roads = JSON.parse(readFileSync(`public/${name}/roads.json`, 'utf8')) as Road[], lanes = lanesOf(roads, () => 0), entries = lanes.filter((l) => !l.fed);
  it('drives on from road to road without a jump', () => {
    let seed = 5; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), cars: Driver[] = []; for (const lane of lanes) for (let s = next() * 90; s < lane.length; s += 200) cars.push({ lane, s, v: lane.v, i: 0, from: null, run: 0 });
    let left = 0, changed = 0, sharp = 0, most = 0; const DT = 1 / 30;
    for (const c of cars) { drive(c, 0, entries, next); let was = poseOf(c); for (let k = 0; k < 900; k++) { const lane = c.lane, gone = drive(c, DT, entries, next), now = poseOf(c); if (gone) left++; else { if (c.lane !== lane) changed++; const h = turn(was, now); if (h > 0.45) { sharp++; if (sharp < 6 && process.env.SHOW) console.log(name, 'turn', h.toFixed(2), c.lane === lane ? 'same' : 'new', now.x | 0, now.z | 0, 'i', c.i, 'of', c.lane.ss.length, 'v', c.v.toFixed(0), 'from', !!c.from); } const far = Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) - c.v * DT * 1.6; if (far > most) most = far; } was = now; } }
    if (process.env.SHOW) console.log(name, lanes.length, 'lanes', entries.length, 'entries', cars.length, 'cars', 'changed lane', changed, 'left the map', left, 'sharp', sharp);
    expect(most).toBeLessThan(0.25); expect(sharp).toBe(0); expect(lanes.length).toBeGreaterThan(300); expect(changed).toBeGreaterThan(left * 0.7);
  }, 30000);
  it('a lane goes on from its end wherever a road goes on there', () => {
    for (const l of lanes) for (const f of l.ends) { const a = poseOn(l, l.length), b = poseOn(f.to, f.s); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(8); expect(a.dx * b.dx + a.dz * b.dz).toBeGreaterThan(0.3); }
  });
});
