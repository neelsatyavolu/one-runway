// San Francisco: another airport is another set of data, chosen before anything is loaded.
import { beforeAll, describe as group, expect, it } from 'vitest';
import { wakeMiles, wakeSeconds } from '../src/sim/aircraft.ts';
import voices from '../public/voices-sfo/index.json';

process.env.AIRPORT = 'ksfo';
const load = async () => ({
  net: await import('../src/sim/network.ts'), ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/scenario.ts')), ...(await import('../src/sim/traffic.ts')),
  ...(await import('../src/sim/forecast.ts')), ...(await import('../src/sim/entry.ts')), words: await import('../src/audio/phrases.ts'), clear: await import('../src/render/clear.ts'), site: await import('../src/render/site.ts'), lights: await import('../src/render/lights.ts'), tell: await import('../src/ui/describe.ts'), game: await import('../src/game.ts'),
});
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);

group('the airport', () => {
  it('has four runways in two crossing pairs', () => {
    expect(m.net.LINES.map((l) => l.id).sort()).toEqual(['01L/19R', '01R/19L', '10L/28R', '10R/28L']);
    for (const l of m.net.LINES) expect(m.net.crossings(l)).toHaveLength(2);
    expect(m.net.lineNamed('10L/28R').length / 0.3048).toBeCloseTo(11856, -2);
  });
  it('lands on the 28s and leaves from the 01s, as on most days', () => { const f = m.net.FLOWS.west!; expect([...f.arrive].sort()).toEqual(['28L', '28R']); expect(f.depart).toEqual(expect.arrayContaining(['01L', '01R'])); });
  it('has its gates on paving, clear of each other', () => { for (const s of Object.values(m.net.STANDS)) expect(m.clear.paved(...s.stop), s.id).toBe(true); });
  it('has no light mast where a wing goes', () => { for (const [x, , z] of m.lights.MASTS) expect(m.clear.clearOfWings(x, z, 3), `${x},${z}`).toBe(true); });
});

group('the day', () => {
  it('is busier than a thousand flights, most of them United and SkyWest', () => {
    expect(m.FLIGHTS.length).toBeGreaterThan(1000);
    expect(m.FLIGHTS.filter((f) => /^(UAL|SKW)/.test(f.id)).length / m.FLIGHTS.length).toBeGreaterThan(0.5);
  });
  it('has overseas flights right through the morning, coming and going', () => {
    const far = m.FLIGHTS.filter((f) => /^(Tokyo|Seoul|Singapore|Sydney|Shanghai|Hong Kong|Taipei|Beijing|Osaka|London|Auckland)$/.test(f.city));
    for (const h of [8, 9, 10, 11]) expect(far.filter((f) => Math.floor(f.at / 3600) === h).length, `${h}:00`).toBeGreaterThan(1);
    for (const id of ['SIA32', 'ANA8', 'KAL23', 'CPA870', 'JAL2', 'CES589']) expect(m.FLIGHTS.find((f) => f.id === id)?.arrival, id).toBe(true);
    expect(m.FLIGHTS.find((f) => f.id === 'CPA870')).toMatchObject({ type: 'a359', then: 'CPA879' });
    expect(new Set(m.FLIGHTS.map((f) => `${f.id}/${f.arrival}`)).size).toBe(m.FLIGHTS.length);
  });
  it('brings nobody in at the wrong end of the day', async () => {
    const { Autopilot } = await import('../src/sim/autopilot.ts'), w = new m.World({ ...m.SCENARIOS.find((q) => q.id === 'open-shift')!, start: 6.5 * 3600, lives: Infinity, asScheduled: true }, 1), a = new Autopilot(w), at = new Map(m.FLIGHTS.filter((f) => f.arrival).map((f) => [f.id, f.at])), seen = new Set<string>();
    while (w.time < 3000) {
      w.step(); a.step(); if (w.over) w.keepOn();
      for (const p of w.planes) if (p.air && p.arrival && at.has(p.id) && !seen.has(p.id)) { seen.add(p.id); expect(Math.abs(w.clock - at.get(p.id)!), p.id).toBeLessThan(3900); }
    }
    expect(seen.size).toBeGreaterThan(8);
  }, 60000);
  it('brings the morning flights from overseas in when they are due', async () => {
    const { FLIGHTS } = await import('../src/sim/traffic.ts'), w = new m.World({ ...m.openShift(m.OPEN), lives: Infinity }, 5), a = new m.Autopilot(w), down = new Map<string, number>(), from = w.clock;
    const due = FLIGHTS.filter((f) => f.arrival && ['b77w', 'b789', 'b78x', 'a359', 'a388', 'b788', 'a333', 'a339', 'b772', 'a35k'].includes(f.type) && f.at > from + 600 && f.at < from + 85 * 60); expect(due.length).toBeGreaterThan(2);
    while (w.clock < from + 98 * 60) { w.step(); a.step(); for (const p of w.planes) if (p.phase === 'rollout' && !down.has(p.id)) down.set(p.id, w.clock); }
    for (const f of due) { expect(down.has(f.id), f.id).toBe(true); expect(Math.abs(down.get(f.id)! - f.at), f.id).toBeLessThan(13 * 60); }
  }, 60000);
  it('plays every shift without two planes touching, and says nothing nobody recorded', () => {
    const { bank, pieces } = m.words;
    for (const s of m.SCENARIOS) {
      const w = new m.World({ ...s, minutes: Infinity, lives: Infinity }), pilot = new m.Autopilot(w);
      for (let i = 0; i < 12 * 60 * 20; i++) { w.step(); pilot.step(); if (i % 400 === 0) for (const p of w.planes) expect(Object.values(m.tell.describe(p)).join(' ')).not.toMatch(/NaN|undefined|\.[ns]\b/); }
      expect(w.over, s.id).not.toBe('crash'); expect(w.stats.landed + w.stats.departed, s.id).toBeGreaterThan(5);
      expect(new Set(w.uses.filter((u) => u.kind === 'depart').map((u) => u.line)).size, s.id).toBeGreaterThan(1);
      for (const l of w.radio) { const p = pieces(l.text, l.from, l.plane); expect(p, l.text).not.toBeNull(); for (const q of p!) if (!q.flight) expect(bank(l.from).has(q.key), `${l.text}: ${q.key}`).toBe(true); }
    }
  }, 60000);
  it('has every flight and word recorded', () => {
    const { banks, flights } = voices as unknown as { banks: Record<string, Record<string, number[]>>; flights: Record<string, number[][]> };
    for (const b of m.words.BANKS) for (const k of m.words.bank(b.side).keys()) expect(banks[b.voice]?.[k], `${b.voice} ${k}`).toBeDefined();
    for (const id of m.words.CALLSIGNS) expect(flights[id], id).toHaveLength(3);
  });
  it('offers an arrival on either runway its exits', () => {
    const g = new m.game.Game(m.SCENARIOS.find((s) => s.id === 'sfo-golden-hour')!), seen = new Set<string>(), pilot = new m.Autopilot(g.world);
    for (let i = 0; i < 9 * 60 * 20 && seen.size < 2; i++) { g.world.step(); pilot.step(); const p = g.world.planes.find((q) => q.phase === 'final' && !seen.has(q.rwy)); if (!p) continue; g.select(p.id); g.run('exit'); expect(g.menu?.items.length ?? 1).toBeGreaterThan(0); seen.add(p.rwy); }
    expect([...seen].sort()).toEqual(['28L', '28R']);
  }, 30000);
  it('never advises a takeoff into the wake of one just cleared on the runway beside it', () => {
    const w = new m.World(m.SCENARIOS.find((s) => s.id === 'open-shift')!, 1); w.planes.length = 0;
    const at = (id: string, type: string, rwy: '01L' | '01R', phase: string) => { const p = w.newPlane(id, 'UAL', type, false, 'F11', 0); Object.assign(p, { rwy, phase, since: w.time }); w.planes.push(p); return p; };
    const heavy = at('UAL1', 'b77w', '01L', 'lined'), small = at('UAL2', 'b738', '01R', 'lined');
    expect(m.fitNow(w, small)?.ok).toBe(true); expect(m.fitNow(w, heavy)?.ok).toBe(true);
    heavy.takeoff = true; expect(m.fitNow(w, small)?.reason).toMatch(/UAL1 goes first/);
    heavy.takeoff = false; small.takeoff = true; expect(m.fitNow(w, heavy)?.ok).toBe(false);
  });
  it('puts the runway that starts on the left first on a hold sign, whichever side it is read from', () => {
    const l = m.net.lineNamed('10R/28L'), at = (s: number, off: number): [number, number] => [l.origin[0] + s * l.u[0] - off * l.u[1], l.origin[1] + s * l.u[1] + off * l.u[0]]; // off: south of it
    expect(m.net.facing(l, at(1500, 80))).toEqual(['10R', '28L']); expect(m.net.facing(l, at(1500, -80))).toEqual(['28L', '10R']);
    expect(m.net.facing(l, at(5, 80))).toEqual(['10R']); expect(m.net.facing(l, at(l.length - 5, -80))).toEqual(['28L']);
  });
  it('has the bay by its runway ends and the freeway behind the terminals', async () => {
    const { places } = await import('../src/audio/places.ts'), at = (x: number, z: number) => places({ x, y: 4, z, rx: 1, rz: 0, inside: false }, 0);
    expect(at(3700, 100).water).toBeGreaterThan(5 * at(1411, 866).water); expect(at(400, 1550).road).toBeGreaterThan(5 * at(1411, 866).road); expect(at(1900, 0).field).toBeGreaterThan(at(400, 1900).field);
  });
  it('names a taxiway once, however many pieces the map cuts it into', () => { expect(m.net.readOut(['T.n', 'T.s', 'T', 'A', 'B', 'A'])).toBe('T, A, B, A'); });
  it('sends big jets bound overseas to 28L and nowhere else, and keeps everyone lighter off it', async () => {
    const { FLIGHTS } = await import('../src/sim/traffic.ts'), { typeOf } = await import('../src/sim/aircraft.ts'), { World } = await import('../src/sim/world.ts'), { SCENARIOS } = await import('../src/sim/scenario.ts');
    const w = new World(SCENARIOS.find((s) => s.id === 'sfo-long-haul')!), ends = (type: string, city: string) => { const p = w.newPlane('UAL999', 'UAL', type, false, 'F11', 0); p.city = city; return [...new Set(w.departureChoices(p, STAND_NODE, 0).map((c) => w.endAt(c.target.slice(2))))].sort(); };
    const STAND_NODE = m.net.STANDS['F11']!.node;
    expect(ends('b77w', 'Hong Kong')).toEqual(['28L']); expect(ends('b789', 'London')).toEqual(['28L']);
    expect(ends('b738', 'Denver')).not.toContain('28L'); expect(ends('b752', 'Newark')).not.toContain('28L');
    for (const f of FLIGHTS.filter((q) => !q.arrival && typeOf(q.type).wake === 'heavy' && !w.mustUse({ type: typeOf(q.type), city: q.city, arrival: false } as never))) expect(ends(f.type, f.city), `${f.type} to ${f.city}`).toContain('01R'); // Hawaii and the mainland: light enough for the short ones
    const far = FLIGHTS.filter((f) => !f.arrival && w.mustUse({ type: typeOf(f.type), city: f.city, arrival: false } as never)); expect(far.length).toBeGreaterThan(40);
    const from = new World(SCENARIOS.find((s) => s.id === 'sfo-long-haul')!); for (const p of from.planes) if (from.mustUse(p)) expect(p.rwy, p.id).toBe('28L');
  });
  it('really sends long flights out in the shifts that are about them', async () => {
    const { World } = await import('../src/sim/world.ts'), { SCENARIOS } = await import('../src/sim/scenario.ts'), { Autopilot } = await import('../src/sim/autopilot.ts');
    for (const id of ['sfo-long-haul', 'sfo-red-eye']) {
      const w = new World(SCENARIOS.find((s) => s.id === id)!), a = new Autopilot(w), gone = new Set<string>();
      while (!w.over) { w.step(); a.step(); for (const p of w.planes) if (p.phase === 'roll' && w.mustUse(p)) { expect(p.rwy, p.id).toBe('28L'); gone.add(p.id); } }
      expect(gone.size, id).toBeGreaterThan(1);
    }
  }, 30000);
});

group('the A380s', () => {
  const big = () => m.FLIGHTS.filter((f) => f.type === 'a388');
  it('are the day\'s real ones, with wake and a name of their own', () => {
    expect(big().map((f) => `${f.id} ${f.city} ${Math.floor(f.gate / 3600)}:${String((f.gate / 60) % 60).padStart(2, '0')}`)).toEqual(['UAE225 Dubai 13:35', 'BAW285 London 14:55', 'UAE226 Dubai 15:40', 'BAW284 London 17:25']);
    expect(m.words.callsign('UAE226')).toBe('Emirates two twenty-six super'); expect(wakeMiles('super', 'large')).toBe(7); expect(wakeSeconds('super', 'heavy')).toBe(180);
  });
  // one hour or less around each, so that they can be watched one by one
  it.each([['UAE225', 13.3, 'A6'], ['UAE226', 15.4, 'A6'], ['BAW284', 17.15, 'A11']])('%s has a gate wide enough, and keeps to the timetable and to 28L', (id, start, gate) => {
    const w = new m.World({ ...m.openShift(m.OPEN), start: start * 3600 }, 1), pilot = new m.Autopilot(w), f = big().find((q) => q.id === id)!; let on: number | null = null, off = false;
    while (w.time < 3600 && !off) {
      w.step(); pilot.step(); if (w.over) w.keepOn();
      for (const p of w.planes) if (p.type.id !== 'a388') expect(m.net.STANDS[p.stand]!.span, `${p.id} at ${p.stand}`).toBeLessThan(70);
      const p = w.plane(id); if (!p) continue; expect(p.stand).toBe(gate); if (p.phase === 'push' || p.phase === 'flare') on ??= w.clock; if (p.phase === 'roll') expect(p.rwy).toBe('28L'); off = p.phase === 'climb' || p.phase === 'parked';
    }
    expect(off, `${id} never got there`).toBe(true); expect(Math.abs(on! - f.at)).toBeLessThan(1200); // the lunchtime rush runs a little late
  }, 90000);
});

group('a takeoff', () => {
  it('does not wait for a plane that is crossing another runway', () => {
    const w = new m.World({ ...m.openShift(m.OPEN), parked: 0 }, 1), p = w.newPlane('UAL1', 'UAL', 'b738', false, 'F11', 0), q = w.newPlane('FDX1', 'FDX', 'b763', false, 'X1', 0);
    Object.assign(p, { rwy: '01R', phase: 'lined', x: 2122, z: 1608 }); Object.assign(q, { rwy: '01R', phase: 'crossing', crossTo: 'E.s', x: 1553, z: 316 });
    expect(m.inFront(p, [p, q], () => false)).toBeNull(); q.crossTo = 'F.o'; expect(m.inFront(p, [p, q], () => false)).toBe('FDX1');
  });
});
