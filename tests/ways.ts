// What every airport asks of the ways in. The airport comes from AIRPORT, set before this is loaded.
import { expect, it } from 'vitest';
import { commandsFor, give } from '../src/commands/commands.ts';
import { comeIn, heightAt, LEFT, moves, moveTo, WAYS, waysOf } from '../src/sim/approach.ts';
import { FLOWS, lineOf, onLine, STANDS } from '../src/sim/network.ts';
import { sweep, pushPlans } from '../src/sim/pushback.ts';
import { wrap } from '../src/sim/geom.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { reaches } from '../src/sim/exits.ts';
import { EXTRAS, FLIGHTS } from '../src/sim/traffic.ts';
import { World } from '../src/sim/world.ts';

const all = Object.entries(WAYS).flatMap(([end, ways]) => ways.map((way) => ({ end, way })));
const alone = (end: string, way: (typeof all)[number]['way'], left = LEFT) => {
  const w = new World({ ...SCENARIOS[1]!, start: 10 * 3600, runway: Object.keys(FLOWS).find((f) => FLOWS[f]!.arrive.includes(end)) ?? Object.keys(FLOWS)[0]! }, 3); w.traffic.paused = true; w.planes.length = 0;
  const stand = Object.values(STANDS).find((s) => s.span > 34 && reaches(s.id, end) && !/^S/.test(s.id))!.id, p = w.newPlane('UAL100', 'UAL', 'b738', true, stand, 500); w.addArrival(p, way, left, end); return { w, p };
};
export function ways(): void {
  it('there is one for every flight, whichever way the wind blows', () => {
    for (const [name, flow] of Object.entries(FLOWS)) for (const f of [...FLIGHTS, ...EXTRAS]) if (f.arrival) expect(flow.arrive.flatMap((e) => waysOf(f.id, f.city, e, flow.arrive.length === 1)).length, `${f.id} from ${f.city}, ${name}`).toBeGreaterThan(0);
  });
  it.each(all)('$end $way.id: joins 14 miles out, comes down gently and lands', ({ end, way }) => {
    const air = comeIn(end, way); expect(air.threshold - air.s).toBeCloseTo(LEFT, 3); const at = air.path.at(air.threshold), [s, t] = onLine(lineOf(end), at.x, at.z); expect(t).toBeCloseTo(0, 1); expect(s).toBeCloseTo(lineOf(end).thresholds[end]!, 0);
    expect(heightAt(end, air, LEFT) / 0.3048).toBeGreaterThan(3500); for (let d = 100; d < LEFT; d += 100) { const fall = heightAt(end, air, d) - heightAt(end, air, d - 100); expect(fall).toBeGreaterThanOrEqual(0); expect(fall).toBeLessThan(6.5); }
    const { w, p } = alone(end, way); let last = { x: p.x, z: p.z, h: p.h }; const start = w.time;
    while (p.phase !== 'rollout' && w.time - start < 600) { w.step(); if (p.phase === 'final' && !p.cleared) give(w, p, 'land'); expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(8); expect(Math.abs(Math.atan2(Math.sin(p.h - last.h), Math.cos(p.h - last.h)))).toBeLessThan(0.02); last = { x: p.x, z: p.z, h: p.h }; }
    expect(p.phase).toBe('rollout'); expect(p.goarounds).toBe(0); expect(w.time - start).toBeGreaterThan(240);
  });
  it('a downwind leg stays on the side its route comes in on, and never goes over the field', () => {
    for (const { end, way } of all) if (way.across) { const [, x, z] = way.fixes.at(-1)!; expect(Math.sign(onLine(lineOf(end), x, z)[1]), `${end} ${way.id}`).toBe(way.side); }
  });
  it('every plane can be sent the long way round, and the short way once it was', () => {
    for (const { end, way } of all) {
      const { w, p } = alone(end, way); while (!moves(p)?.longer && w.time < 90) w.step(); const can = moves(p); expect(can?.longer, `${end} ${way.id}`).toBeTruthy(); const was = p.air!.threshold - p.air!.s, at = { x: p.x, z: p.z };
      expect(commandsFor(w, p).some((c) => c.id === 'extend')).toBe(true); expect(give(w, p, 'extend').ok).toBe(true); expect(p.air!.threshold - p.air!.s, `${end} ${way.id}`).toBeGreaterThan(was + 700); const q = p.air!.path.at(p.air!.s); expect(Math.hypot(q.x - at.x, q.z - at.z)).toBeLessThan(5);
      const back = moves(p); if (back?.shorter) { const long = p.air!.threshold - p.air!.s; moveTo(p, back.kind, back.shorter); expect(p.air!.threshold - p.air!.s).toBeLessThan(long); }
      while (p.phase !== 'rollout' && w.time < 900) { w.step(); if (p.phase === 'final' && !p.cleared) give(w, p, 'land'); } expect(p.phase, `${end} ${way.id}`).toBe('rollout');
    }
  }, 60000);
  it('sent round again and told to go further each time it can, it never jumps or snaps', () => {
    for (const end of new Set(all.map((a) => a.end))) {
      const { w, p } = alone(end, all.find((a) => a.end === end)!.way); while (p.phase !== 'final') w.step(); while (p.air!.threshold - p.air!.s > 3000) w.step(); expect(give(w, p, 'around').ok).toBe(true); while ((p.phase as string) !== 'pattern') w.step();
      let told = 0, spin = 0, last = { x: p.x, z: p.z, h: p.h }; const until = w.time + 900;
      while ((p.phase as string) === 'pattern' && w.time < until) {
        if (moves(p)?.longer && give(w, p, 'extend').ok) told++;
        w.step(); const now = wrap(p.h - last.h), at = `${end} at ${w.time.toFixed(1)}, told ${told}`; expect(Math.hypot(p.x - last.x, p.z - last.z), at).toBeLessThan(8); if (spin) expect(Math.abs(now - spin), at).toBeLessThan(0.0016); spin = now; last = { x: p.x, z: p.z, h: p.h };
      }
      expect(told, end).toBeGreaterThan(1);
    }
  }, 60000);
  it('sent round while it still turns onto the final, it finishes the turn', () => {
    for (const end of new Set(all.map((a) => a.end))) {
      const { w, p } = alone(end, all.find((a) => a.end === end)!.way), off = () => Math.abs(onLine(lineOf(end), p.x, p.z)[1]); while (!(p.phase === 'final' || off() < 70)) w.step(); while (p.phase !== 'final' && off() > 40) w.step();
      if (!commandsFor(w, p).some((c) => c.id === 'around')) while (!commandsFor(w, p).some((c) => c.id === 'around')) w.step();
      give(w, p, 'around'); let last = { x: p.x, z: p.z, h: p.h }, spin: number | null = null;
      for (let i = 0; i < 400; i++) { w.step(); const now = wrap(p.h - last.h); expect(Math.hypot(p.x - last.x, p.z - last.z), end).toBeLessThan(8); if (spin !== null) expect(Math.abs(now - spin), end).toBeLessThan(0.0016); spin = now; last = { x: p.x, z: p.z, h: p.h }; }
    }
  });
  it('every pushback begins straight back from where the plane stands', () => {
    const w = new World(SCENARIOS[1]!, 3); w.traffic.paused = true; w.planes.length = 0;
    for (const s of Object.values(STANDS)) for (const type of ['c68a', 'b738', 'b77w']) {
      const p = w.newPlane('UAL100', 'UAL', type, false, s.id, 500); if (p.type.span > s.span) continue; p.h = s.heading;
      for (const plan of pushPlans(w, p)) { const way = sweep(p, plan); expect(Math.abs(wrap(way[0]!.h - s.heading)), `${s.id} ${type}`).toBeLessThan(0.004); expect(Math.abs(wrap(way[1]!.h - s.heading)), `${s.id} ${type}, 3 m on`).toBeLessThan(0.03); }
    }
  });
}
