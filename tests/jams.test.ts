// Mornings that once locked San Francisco's ramps for good, played again on the real timetable.
import { beforeAll, describe as group, expect, it } from 'vitest';

process.env.AIRPORT = 'ksfo';
const load = async () => ({ ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/scenario.ts')) });
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);

group('nobody stands still for good', () => {
  it.each([[1, 7, 2100], [5, 6, 4600], [2, 11, 3600]])('day %i from %i:00', (seed, hour, until) => {
    const open = m.SCENARIOS.find((s) => s.id === 'open-shift')!, w = new m.World({ ...open, start: hour * 3600, lives: Infinity, asScheduled: true }, seed), a = new m.Autopilot(w);
    const still = new Map<string, number>(), stuck = new Set<string>(), across = new Set<string>(), high = new Set<string>(); let joined = 0;
    while (w.time < until) {
      w.step(); a.step(); if (w.over) w.keepOn();
      for (const p of w.planes) {
        const rest = p.drive && p.v < 0.1 ? (still.get(p.id) ?? 0) + m.STEP : 0; still.set(p.id, rest);
        const facing = p.blockedBy ? w.plane(p.blockedBy)?.blockedBy === p.id : false;
        if (facing && rest > 240) stuck.add(p.id); // each waits for the other
        if (p.phase === 'crossing' && w.onRunway(p, w.crossingLine(p)!) && rest > 25 && !p.drive!.brakeFor && w.plane(p.blockedBy ?? '')?.phase === 'final') across.add(p.id); // left standing on the runway for a plane still in the air
        if (p.phase === 'pattern' && p.v > 100 && !high.has(p.id)) { high.add(p.id); joined++; expect(w.planes.every((q) => q === p || q.alt < 100 || Math.hypot(q.x - p.x, q.z - p.z) > (q.arrival && q.rwy !== p.rwy ? 1400 : 2500)), `${p.id} joined on top of another`).toBe(true); }
      }
    }
    expect([...stuck]).toEqual([]); expect([...across]).toEqual([]); expect(joined).toBeGreaterThan(8);
  }, 60000);
});

group('squeezing by', () => {
  it('passes the plane it stood nose to nose with, but still brakes for any other', () => {
    const w = new m.World({ ...m.SCENARIOS[1]!, lives: Infinity }, 1), a = new m.Autopilot(w); let p: ReturnType<typeof w.plane>;
    while (!(p = w.planes.find((q) => q.phase === 'taxiOut' && q.v > 4 && q.drive!.path.length - q.drive!.s > 300)) && w.time < 1500) { w.step(); a.step(); }
    const [old, other] = w.planes.filter((q) => q.phase === 'gate'), faced = (w as unknown as { lookout: { faced: Map<string, { by: string; t: number; past: Set<string> }> } }).lookout.faced;
    const ahead = (q: typeof old, by: number) => { const at = p!.drive!.path.at(p!.drive!.s + by); Object.assign(q!, { x: at.x, z: at.z, phase: 'ready', drive: null, delay: 1e9 }); };
    for (const q of w.planes) if (q !== p && q.phase !== 'gate') q.x += 1e5; // nobody else about
    ahead(old, 15); for (let i = 0; i < 4; i++) w.step(); expect(p!.drive!.brakeFor).toBe(old!.id);
    faced.set(p!.id, { by: '', t: 0, past: new Set([old!.id]) }); for (let i = 0; i < 4; i++) w.step(); expect(p!.drive!.brakeFor).toBeNull();
    ahead(other, 15); for (let i = 0; i < 4; i++) w.step(); expect(p!.drive!.brakeFor).toBe(other!.id);
    for (let i = 0; i < 40 * 20 && p!.drive!.brakeFor; i++) { other!.blockedBy = p!.id; w.step(); } expect(p!.drive!.brakeFor).toBeNull(); // and past that one too, after a while
  }, 30000);
});

group('callsigns', () => {
  it('stay real when an airline has one flight a day and the plane at the gate already is it', async () => {
    const { STANDS } = await import('../src/sim/network.ts'), w = new m.World(m.SCENARIOS[1]!, 3), used = new Set(w.planes.map((p) => p.stand)), stand = Object.values(STANDS).find((s) => s.span >= 61 && !used.has(s.id))!;
    const p = w.newPlane('ELY49', 'ELY', 'b788', true, stand.id, 0); w.addAtGate(p);
    for (let i = 0; i < 3; i++) { p.phase = 'parked'; p.since = -1e6; w.traffic.turnedAround(p); expect(p.id).toBe('ELY49'); }
  });
});
