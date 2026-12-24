// San Francisco's north side: freighters and private jets have both 28s between them and the runways they leave from.
import { beforeAll, describe as group, expect, it } from 'vitest';

process.env.AIRPORT = 'ksfo';
const load = async () => ({ ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/scenario.ts')), exits: await import('../src/sim/exits.ts') });
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);

group('the north side', () => {
  it('sends its flights over the 28s, parks what lands, and every pilot stopped at a line says so', () => {
    const w = new m.World({ ...m.SCENARIOS[1]!, minutes: Infinity, lives: Infinity }, 13), a = new m.Autopilot(w), over = new Set<string>(), parked = new Set<string>(), left = new Set<string>(), mute = new Map<string, number>(), silent = new Set<string>();
    while (w.time < 2100) {
      w.step(); a.step(); if (w.over) w.keepOn();
      for (const p of w.planes) {
        if (/^(FDX|EJA)/.test(p.id)) { if (p.phase === 'crossing') over.add(p.id); if (p.arrival && p.phase === 'parked') parked.add(p.id); if (!p.arrival && p.phase === 'climb') left.add(p.id); }
        // standing at a runway with nobody in the way, and the game does not count it as waiting
        const stuck = p.phase === 'taxiOut' && p.v < 0.05 && !p.drive!.brakeFor && !p.blockedBy && p.drive!.stopAt - p.drive!.s < 1.6, was = mute.get(p.id) ?? 0;
        mute.set(p.id, stuck && p.waiting === 0 ? was + m.STEP : 0); if (was > 5) silent.add(p.id);
      }
    }
    expect([...silent]).toEqual([]); expect(over.size).toBeGreaterThan(1); expect(left.size).toBeGreaterThan(0); expect(parked.size).toBeGreaterThan(0);
  }, 60000);
});

group('the gates', () => {
  it('are mostly taken when a shift opens, with room left for whoever lands', async () => {
    const { STANDS } = await import('../src/sim/network.ts');
    for (const s of m.SCENARIOS) {
      const w = new m.World(s), held = w.planes.map((p) => p.stand); expect(new Set(held).size, s.id).toBe(held.length);
      expect(held.length / Object.keys(STANDS).length, s.id).toBeGreaterThan(0.55); expect(held.length / Object.keys(STANDS).length, s.id).toBeLessThan(0.85); // fullest late at night
      expect(new Set(w.planes.map((p) => p.id)).size).toBe(held.length);
    }
  }, 30000);
});

group('long flights to 28L', () => {
  it('can go round the south end of the 1s by L, over no runway, or straight over both', async () => {
    const { pushPlan } = await import('../src/sim/pushback.ts');
    for (const gate of ['A10', 'A6', 'G9', 'G2']) {
      const w = new m.World({ ...m.SCENARIOS[1]!, parked: 0 }), p = w.newPlane('EVA27', 'EVA', 'b77w', false, gate, 0); p.city = 'Taipei'; w.addAtGate(p);
      const push = pushPlan(w, p)!, ways = w.departureChoices(p, push.node, push.heading).map((c) => c.route);
      expect(ways.some((r) => r.via.includes('L') && !r.crosses), gate).toBe(true); expect(ways.some((r) => r.crosses), gate).toBe(true);
    }
  });
});
