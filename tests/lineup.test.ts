// A plane that is lined up stands on the centreline, pointing down the runway, whatever its length.
import { expect, it } from 'vitest';
import { TYPES } from '../src/sim/aircraft.ts';
import { wrap } from '../src/sim/geom.ts';
import { CONNECTORS, heading, lineOf, onLine, type RunwayEnd } from '../src/sim/network.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

it('every type lines up straight from every entry', () => {
  const bad: string[] = [];
  for (const c of Object.values(CONNECTORS)) for (const end of Object.keys(c.entries) as RunwayEnd[]) for (const type of Object.keys(TYPES)) {
    const w = new World({ ...SCENARIOS.at(-1)!, parked: 0, asScheduled: false }, 1); w.traffic.step = () => {};
    const p = w.newPlane('T1', 'UAL', type, false, '', 0), first = c.entries[end]![0]!, h = Math.atan2(first[1] - c.hold[1], first[0] - c.hold[0]);
    Object.assign(p, { rwy: end, phase: 'holding', x: c.hold[0] - Math.cos(h) * 2, z: c.hold[1] - Math.sin(h) * 2, h });
    p.drive = { path: { at: () => p }, s: 0, spans: [], nodes: [{ id: `H:${c.id}`, s: 0 }] } as never; w.planes.push(p);
    w.startEntering(p);
    let far = 0; for (let t = 0; t < 120 && p.phase === 'entering'; t += STEP) { w.step(); far = Math.max(far, Math.hypot(p.x - c.hold[0], p.z - c.hold[1])); }
    const off = onLine(lineOf(end), p.x, p.z)[1], turn = (wrap(p.h - heading(end)) * 180) / Math.PI, main = onLine(lineOf(end), p.x - Math.cos(p.h) * p.type.wheelbase, p.z - Math.sin(p.h) * p.type.wheelbase)[1];
    if (p.phase !== 'lined' || Math.abs(off) > 0.4 || Math.abs(main) > 0.4 || Math.abs(turn) > 0.6 || far > 210) bad.push(`${type} at ${c.id}: ${p.phase}, nose ${off.toFixed(1)} m, wheels ${main.toFixed(1)} m, ${turn.toFixed(1)} degrees, ${Math.round(far)} m on`);
  }
  expect(bad).toEqual([]);
}, 30000);
