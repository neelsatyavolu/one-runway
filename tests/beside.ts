// Nobody is pushed back into a plane at another gate, whether it is in the traffic or only stands there as scenery.
import { describe, expect, it } from 'vitest';

const now = process.env.AIRPORT as 'ksan' | 'ksfo' | 'katl';
const { typeOf } = await import('../src/sim/aircraft.ts'), { AIRLINES } = await import('../src/sim/airlines.ts'), { clash } = await import('../src/sim/beside.ts'), { touching } = await import('../src/sim/contact.ts');
const { STANDS } = await import('../src/sim/network.ts'), { brushes, pushPlans, sweep } = await import('../src/sim/pushback.ts'), { SCENARIOS } = await import('../src/sim/scenario.ts'), { Autopilot } = await import('../src/sim/autopilot.ts'), { STEP, World } = await import('../src/sim/world.ts');
const { STORED } = await import('../src/render/stored.ts');
type Plane = InstanceType<typeof World>['planes'][number];

describe(`gates side by side at ${now}`, () => {
  const world = new World({ ...SCENARIOS[0]!, parked: 0, asScheduled: false }, 1);
  const standing = (type: string, stand: string): Plane => { const s = STANDS[stand]!; return Object.assign(world.newPlane('T1', 'UAL', type, false, stand, 0), { x: s.stop[0], z: s.stop[1], h: s.heading }); };

  it('keeps scenery planes out of every way back from a gate', () => {
    const bad: string[] = [];
    for (const s of Object.values(STANDS)) for (const type of new Set(AIRLINES.filter((l) => l.area.split('/').includes(s.area)).flatMap((l) => l.types.map(([t]) => t)))) {
      if (typeOf(type).span > s.span + 0.5) continue;
      const p = standing(type, s.id), near = STORED.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 200); if (!near.length) continue;
      for (const plan of pushPlans(world, p)) { const poses = sweep(p, plan); for (const q of near) if (brushes(p, poses, q)) bad.push(`${type} from ${s.id} into the ${q.airline} at ${Math.round(q.x)}, ${Math.round(q.z)}`); }
    }
    expect(bad).toEqual([]);
  }, 60000);

  it('knows a pair of gates that is too tight for two big planes, but not for small ones', () => {
    const [a, b, big, small] = { ksan: ['49', '50', 'b763', 'e75l'], ksfo: ['B16', 'B19', 'b789', 'e75l'], katl: ['B21', 'B19', 'b763', 'e75l'] }[now] as [string, string, string, string];
    expect(clash(world, typeOf(now === 'ksfo' ? big : 'b738'), a, typeOf(big), b)).toBe(true);
    expect(clash(world, typeOf(small), a, typeOf(small), b)).toBe(false);
  });

  it('pushes everybody back clear of the planes at their gates', () => {
    const w = new World({ ...SCENARIOS.find((s) => s.id === 'open-shift')!, asScheduled: true, start: 7 * 3600 }, 5), pilot = new Autopilot(w), hits = new Set<string>(); let pushes = 0;
    for (let i = 0; i < 1500 / STEP; i++) {
      w.step(); pilot.step(); if (i % 20) continue;
      for (const p of w.planes) { if (p.phase !== 'push') continue; pushes++; for (const q of w.planes) if (q !== p && (q.phase === 'gate' || q.phase === 'parked') && touching(p, q)) hits.add(`${p.id} from ${p.stand} into ${q.id} at ${q.stand}`); }
    }
    expect(pushes).toBeGreaterThan(100); expect([...hits]).toEqual([]);
  }, 60000);
});
