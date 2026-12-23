import { describe, expect, it } from 'vitest';
import { touching } from '../src/sim/contact.ts';
import { pushPlan } from '../src/sim/pushback.ts';
import { commandsFor, give } from '../src/commands/commands.ts';
import { TYPES, wakeMiles, wakeSeconds } from '../src/sim/aircraft.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { fitNow } from '../src/sim/forecast.ts';
import { Blocks } from '../src/sim/blocks.ts';
import { takeoffRun } from '../src/sim/flight.ts';
import { Path } from '../src/sim/geom.ts';
import { CONFLICTS, CONNECTORS, RUNWAY, STANDS } from '../src/sim/network.ts';
import { SCENARIOS, type Scenario, OPEN, isOpenShift, openShift } from '../src/sim/scenario.ts';
import { AIRLINES } from '../src/sim/traffic.ts';
import { STEP, World } from '../src/sim/world.ts';

const scenario = (over: Partial<Scenario> = {}): Scenario => ({ ...SCENARIOS[1]!, ...over });
const empty = (over: Partial<Scenario> = {}) => scenario({ parked: 0, arrivals: [1e9, 1e9], departures: [1e9, 1e9], minutes: 600, ...over });
const run = (w: World, until: () => boolean, most = 900) => { const end = w.time + most; while (!until() && w.time < end && !w.over) w.step(); return until(); };
/** One arrival about to turn onto the approach. */
function withArrival(typeId = 'b738', stand = '112', over: Partial<Scenario> = {}) {
  const w = new World(empty(over)); (w.traffic as unknown as { nextArrival: number }).nextArrival = 1e9;
  const p = w.newPlane('SWA100', 'SWA', typeId, true, stand, 400);
  w.addArrival(p, 1, 8000);
  return { w, p };
}
function withDeparture(typeId = 'b738', stand = '112', over: Partial<Scenario> = {}) {
  const w = new World(empty(over)); (w.traffic as unknown as { nextArrival: number }).nextArrival = 1e9;
  const p = w.newPlane('SWA200', 'SWA', typeId, false, stand, 0);
  w.addAtGate(p);
  return { w, p };
}

describe('paths', () => {
  it('rounds corners and keeps places in order', () => {
    const p = new Path([[0, 0], [100, 0], [100, 100]], 30);
    expect(p.length).toBeLessThan(200);
    for (let i = 1; i < p.ss.length; i++) { expect(p.ss[i]!).toBeGreaterThan(p.ss[i - 1]!); expect(p.us[i]!).toBeGreaterThanOrEqual(p.us[i - 1]!); }
    expect(p.at(p.length)).toMatchObject({ x: 100, z: 100 });
  });
});

describe('blocks', () => {
  it('refuses a step that would leave two planes nose to nose', () => {
    const b = new Blocks();
    b.take('e:0:0', 'A'); b.take('e:0:1', 'B');
    expect(b.safe([{ id: 'A', held: new Set(['e:0:0']), ahead: ['e:0:1'] }, { id: 'B', held: new Set(['e:0:1']), ahead: ['e:0:0'] }])).toBe(false);
    expect(b.safe([{ id: 'A', held: new Set(['e:0:0']), ahead: ['e:0:1'] }, { id: 'B', held: new Set(['e:0:1']), ahead: [] }])).toBe(true);
  });
});

describe('every gate', () => {
  for (const end of ['27', '09'] as const) it(`works for every plane that uses it, runway ${end}`, () => {
    const w = new World(empty({ runway: end }));
    for (const s of Object.values(STANDS)) for (const line of AIRLINES.filter((a) => a.area === s.area)) for (const [id] of line.types) {
      if (TYPES[id]!.span > s.span + 0.5) continue;
      const p = w.newPlane('X1', line.code, id, false, s.id, 0);
      expect(pushPlan(w, p), `push ${s.id} ${id}`).not.toBeNull();
      for (const c of Object.values(CONNECTORS)) if (c.exits[end]) expect(w.routeIn(p, c.id), `${c.id} to ${s.id} ${id}`).not.toBeNull();
    }
  });
});

describe('looking out', () => {
  it('stops for a plane standing in the way, and goes on when it has left', () => {
    const { w, p } = withArrival(); p.routed = true; run(w, () => p.phase === 'final'); give(w, p, 'land'); expect(run(w, () => p.phase === 'taxiIn')).toBe(true);
    const q = w.newPlane('SWA101', 'SWA', 'b738', true, '113', 400), at = p.drive!.path.at(p.drive!.s + 90); Object.assign(q, { phase: 'taxiOut', x: at.x, z: at.z, h: at.h + 1.5, alt: 0, v: 0, holdPosition: true }); q.drive = { ...p.drive!, stopAt: 0, s: 0 };
    const others = w.planes; others.push(q); const still = () => { q.x = at.x; q.z = at.z; q.v = 0; };
    for (let i = 0; i < 20 * 60; i++) { w.step(); still(); }
    expect(w.over).toBeNull(); expect(p.v).toBe(0); expect(p.blockedBy).toBe('SWA101'); expect(touching(p, q)).toBe(false);
    others.splice(others.indexOf(q), 1); expect(run(w, () => p.v > 3, 60)).toBe(true);
  });
});

describe('landing', () => {
  it('breaks off by itself rather than fly into the plane ahead', () => {
    const { w, p } = withArrival(); run(w, () => p.phase === 'final');
    const q = w.newPlane('SWA101', 'SWA', 'b738', true, '113', 400); w.addArrival(q, 1, 8000);
    // put it on the same final, a little over a mile behind, and faster
    Object.assign(q, { phase: 'final', x: p.x, z: p.z, alt: p.alt + 90, h: p.h, v: p.v + 25 }); q.air = { ...p.air!, s: p.air!.s - 2100 };
    give(w, p, 'land'); give(w, q, 'land');
    run(w, () => q.phase !== 'final' || p.phase !== 'final');
    expect([p.phase, q.phase, w.over]).toEqual(['final', 'goaround', null]);
    expect(run(w, () => p.phase === 'rollout')).toBe(true); expect(w.over).toBeNull();
  });
  it('lands when cleared, leaves the runway and parks', () => {
    const { w, p } = withArrival();
    p.routed = true;
    expect(run(w, () => p.phase === 'final')).toBe(true);
    expect(give(w, p, 'land').ok).toBe(true);
    expect(run(w, () => p.phase === 'rollout')).toBe(true);
    const past = RUNWAY.thresholds['27'] - p.x;
    expect(past).toBeGreaterThan(200); expect(past).toBeLessThan(750);
    expect(run(w, () => p.phase === 'taxiIn')).toBe(true);
    expect(run(w, () => p.phase === 'parked', 900)).toBe(true);
    expect(Math.hypot(p.x - STANDS['112']!.stop[0], p.z - STANDS['112']!.stop[1])).toBeLessThan(1);
    expect(p.held).toEqual(new Set(['s:112']));
  });
  it('goes around without a clearance, and comes back', () => {
    const { w, p } = withArrival();
    expect(run(w, () => p.phase === 'goaround')).toBe(true);
    expect(p.alt).toBeGreaterThan(20);
    expect(w.stats.goarounds).toBe(1);
    expect(run(w, () => p.phase === 'final', 900)).toBe(true);
  });
  it('goes around when the runway is taken', () => {
    const { w, p } = withArrival();
    run(w, () => p.phase === 'final'); give(w, p, 'land');
    const q = w.newPlane('ASA1', 'ASA', 'b739', false, '40', 0);
    q.x = 2000; q.z = 0; q.phase = 'lined'; q.h = Math.PI; w.planes.push(q);
    q.drive = p.drive;
    expect(run(w, () => p.phase === 'goaround')).toBe(true);
  });
  it('never turns off faster than the exit allows', () => {
    for (const typeId of ['b737', 'a321', 'b77w', 'e55p']) {
      const { w, p } = withArrival(typeId, typeId === 'b77w' ? '48' : typeId === 'e55p' ? 'G1' : '112');
      p.routed = true;
      run(w, () => p.phase === 'final'); give(w, p, 'land');
      run(w, () => p.phase === 'rollout');
      const c = CONNECTORS[p.exit!]!.exits['27']!;
      run(w, () => p.x < c.path[0]![0]);
      expect(p.v, `${typeId} at ${p.exit}`).toBeLessThan(c.speed + 1.5);
      expect(run(w, () => p.phase === 'taxiIn', 120), typeId).toBe(true);
    }
  });
});

describe('leaving', () => {
  it('pushes back, taxis and holds short until told', () => {
    const { w, p } = withDeparture();
    expect(run(w, () => p.phase === 'ready')).toBe(true);
    run(w, () => p.delay < 0);
    const list = w.taxiChoices(p);
    expect(list.length).toBeGreaterThan(1);
    expect(give(w, p, 'taxi', list[0]!.id).ok).toBe(true);
    expect(run(w, () => p.phase === 'holding')).toBe(true);
    expect(w.onRunway(p)).toBe(false);
    const x = p.x; for (let i = 0; i < 400; i++) w.step();
    expect(p.x).toBe(x);
    give(w, p, 'lineup');
    expect(run(w, () => p.phase === 'lined')).toBe(true);
    expect(Math.abs(p.z)).toBeLessThan(1.5);
    give(w, p, 'takeoff');
    expect(run(w, () => p.phase === 'climb', 90)).toBe(true);
    expect(p.alt).toBeGreaterThanOrEqual(0);
    expect(run(w, () => !w.planes.includes(p), 400)).toBe(true);
  });
  it('two planes told onto the same spot from both sides never touch', () => {
    for (const order of [0, 1]) for (const later of [0, 3, 9]) {
      const { w, p } = withDeparture(), q = w.newPlane('EJA904', 'EJA', 'c68a', false, 'G1', 0); w.addAtGate(q);
      for (const [a, end] of [[p, 'B1'], [q, 'C1']] as const) { run(w, () => a.phase === 'ready' && a.delay < 0); expect(give(w, a, 'taxi', w.taxiChoices(a).find((c) => c.target.endsWith(end))!.id).ok).toBe(true); }
      expect(run(w, () => p.phase === 'holding' && q.phase === 'holding')).toBe(true);
      const [a, b] = order ? [q, p] : [p, q], at = w.time; give(w, a, 'lineup'); run(w, () => w.time > at + later); give(w, b, 'lineup');
      run(w, () => w.time > at + 90); expect(w.over, `${order} ${later}`).toBeNull(); expect([a, b].filter((x) => x.phase === 'lined').length).toBeGreaterThan(0);
      // both told to go at once: the one behind waits for the one in front
      give(w, b, 'takeoff'); give(w, a, 'takeoff'); expect(run(w, () => [a, b].every((x) => x.phase === 'climb' || !w.planes.includes(x)), 300), `${order} ${later}`).toBe(true); expect(w.crash).toBeNull();
    }
  });
  it('planes of any size line up one after the other, whoever is first, and both leave', () => {
    const wide = (w: World) => { const p = w.newPlane('BAW1', 'BAW', 'b789', false, '48', 0); w.addAtGate(p); return p; }, jet = (w: World) => { const q = w.newPlane('EJA904', 'EJA', 'c68a', false, 'G1', 0); w.addAtGate(q); return q; };
    for (const spot of ['C1', 'C2']) for (const order of [0, 1]) for (const later of [0, 6, 40]) {
      const w = new World(empty()), p = wide(w), q = jet(w), name = `${spot} ${order} ${later}`;
      for (const [a, end] of [[p, 'B1'], [q, spot]] as const) { run(w, () => a.phase === 'ready' && a.delay < 0); expect(give(w, a, 'taxi', w.taxiChoices(a).find((c) => c.target.endsWith(end))!.id).ok, name).toBe(true); }
      expect(run(w, () => p.phase === 'holding' && q.phase === 'holding', 1500), name).toBe(true);
      const [a, b] = order ? [q, p] : [p, q], at = w.time; give(w, a, 'lineup'); run(w, () => w.time > at + later); give(w, b, 'lineup'); run(w, () => w.time > at + later + 60); expect(w.crash, name).toBeNull();
      give(w, a, 'takeoff'); give(w, b, 'takeoff');
      expect(run(w, () => [p, q].every((x) => x.phase === 'climb' || !w.planes.includes(x)), 300), name).toBe(true); expect(w.crash, name).toBeNull();
    }
  }, 30_000);
  it('a landing plane keeps no ground from someone who has to pass before it can leave', () => {
    // three planes round B9 once waited for each other for the rest of the shift
    const w = new World({ ...SCENARIOS.find((s) => s.id === 'bay-breeze')!, minutes: 40, curfew: null, seed: 13, lives: Infinity }, 13), a = new Autopilot(w);
    while (!w.over) { w.step(); a.step(); }
    expect(w.stats.landed).toBeGreaterThan(11);
  });
  it('a plane waiting to cross still waits after a change of route', () => {
    const { w, p } = withArrival('c68a', 'G1'); run(w, () => p.phase === 'final'); give(w, p, 'land'); expect(run(w, () => p.phase === 'rollout')).toBe(true);
    const south = w.exits(p, 2.4).find((x) => x.id.startsWith('B'))!; give(w, p, 'exit', south.id); expect(run(w, () => p.phase === 'taxiIn')).toBe(true);
    for (let k = 0; k < 90; k++) { const at = w.time, list = w.taxiChoices(p); if (list.length) give(w, p, 'taxi', list[k % list.length]!.id); run(w, () => w.time > at + 3); expect(w.onRunway(p), String(k)).toBe(false); }
    expect(commandsFor(w, p).some((c) => c.id === 'cross')).toBe(true);
    give(w, p, 'cross'); expect(run(w, () => p.phase === 'parked', 600)).toBe(true);
  });
  it('a takeoff waits for a plane told to cross, and for one stopped on the runway', () => {
    const { w, p } = withDeparture(), q = w.newPlane('FDX1', 'FDX', 'b763', true, 'K1', 400);
    run(w, () => p.phase === 'ready' && p.delay < 0); give(w, p, 'taxi', w.taxiChoices(p).find((c) => c.target.endsWith('B2'))!.id); expect(run(w, () => p.phase === 'holding')).toBe(true); give(w, p, 'lineup'); expect(run(w, () => p.phase === 'lined')).toBe(true);
    // a landed plane that cannot leave: its tail is still over the runway
    Object.assign(q, { phase: 'rollout', x: 1300, z: 12, h: 1.2, alt: 0, v: 0, exit: 'B6', touchdown: w.time - 60 }); const at = { x: q.x, z: q.z };
    w.planes.push(q); q.drive = { ...p.drive!, stopAt: 0, s: 0 }; q.holdPosition = true; const t = w.time; expect(fitNow(w, p)!.ok).toBe(false); give(w, p, 'takeoff');
    run(w, () => { Object.assign(q, at, { h: 1.2, v: 0, phase: 'rollout' }); return w.time > t + 60; }); expect(p.phase).toBe('lined'); expect(p.blockedBy).toBe('FDX1');
    w.planes.splice(w.planes.indexOf(q), 1); expect(run(w, () => p.phase === 'climb', 120)).toBe(true);
  });
  it('nobody pulls out in front of a takeoff, and nobody takes off at a plane further on', () => {
    for (const first of [0, 1]) {
      const { w, p } = withDeparture(), q = w.newPlane('SWA300', 'SWA', 'b738', false, '113', 0); w.addAtGate(q);
      for (const [a, end] of [[p, 'B1'], [q, 'B4']] as const) { run(w, () => a.phase === 'ready' && a.delay < 0); expect(give(w, a, 'taxi', w.taxiChoices(a).find((c) => c.target.endsWith(end))!.id).ok).toBe(true); }
      expect(run(w, () => p.phase === 'holding' && q.phase === 'holding')).toBe(true);
      if (first) { give(w, p, 'takeoff'); expect(run(w, () => p.phase === 'roll', 90)).toBe(true); give(w, q, 'takeoff'); } // rolling already when the other is told to go
      else { give(w, q, 'lineup'); expect(run(w, () => q.phase === 'lined', 90)).toBe(true); give(w, p, 'takeoff'); const at = w.time; run(w, () => w.time > at + 90); expect(p.phase).not.toBe('roll'); give(w, q, 'takeoff'); }
      expect(run(w, () => [p, q].every((x) => x.phase === 'climb' || !w.planes.includes(x)), 300), String(first)).toBe(true); expect(w.crash).toBeNull();
    }
  });
  it('suggests the shortest runway that is comfortably enough for the type', () => {
    for (const [type, stand, at] of [['e75l', '112', 'H:B4'], ['b38m', '112', 'H:B2'], ['b789', '48', null]] as const) {
      const { w, p } = withDeparture(type, stand, { wind: 0 }); p.mass = p.type.takeoffMass; run(w, () => p.phase === 'ready');
      expect(w.suggested(p, w.taxiChoices(p)), type).toBe(at); // null: the full length, which comes first anyway
    }
  });
  it('does not offer a short runway to a heavy plane', () => {
    const { w, p } = withDeparture('b789', '48');
    run(w, () => p.phase === 'ready');
    const offered = w.taxiChoices(p).map((c) => c.target.slice(2));
    expect(offered).toContain('B1'); expect(offered).not.toContain('B4');
    for (const id of offered) expect(w.runwayLeft(id)).toBeGreaterThan(takeoffRun(p.type, p.mass, w.headwind, 1) * 1.15);
  });
});

describe('rules at their limits', () => {
  it('wake', () => {
    expect(wakeMiles('heavy', 'large')).toBe(5); expect(wakeMiles('large', 'large')).toBe(3);
    expect(wakeSeconds('heavy', 'large')).toBe(120); expect(wakeSeconds('large', 'large')).toBe(0);
  });
  it('a crossing plane counts as on the runway at once', () => {
    const { w, p } = withArrival('e55p', 'G1'); p.phase = 'crossing'; p.z = -80;
    expect(w.occupants()).toContain(p);
  });
  it('planes that touch end the shift', () => {
    const { w, p } = withArrival();
    const q = w.newPlane('ASA1', 'ASA', 'b739', true, '40', 0);
    Object.assign(p, { x: 1000, z: 0, h: Math.PI, alt: 0 }); Object.assign(q, { x: 1020, z: 5, h: 0, alt: 0 });
    expect(touching(p, q)).toBe(true);
    Object.assign(q, { x: 1000, z: 70 });
    expect(touching(p, q)).toBe(false);
  });
});

describe('takeoff runs', () => {
  // all-engine ground runs one would expect at these weights, from public airport planning charts, rounded
  const near: Record<string, [number, number]> = { b738: [1200, 1650], a320: [1100, 1500], a321: [1300, 1750], b77w: [1700, 2400], b789: [1800, 2500], e75l: [950, 1400] };
  for (const [id, [lo, hi]] of Object.entries(near)) it(id, () => { const d = takeoffRun(TYPES[id]!); expect(d).toBeGreaterThan(lo); expect(d).toBeLessThan(hi); });
});

describe('whole shifts', () => {
  const play = (seed: number, minutes: number, over: Partial<Scenario> = {}) => {
    const w = new World(scenario({ minutes, seed, ...over }), seed), a = new Autopilot(w);
    while (!w.over) { w.step(); a.step(); }
    return w;
  };
  it('same seed, same shift', () => {
    const sum = (w: World) => JSON.stringify([w.score, w.stats, w.planes.map((p) => [p.id, p.x, p.z, p.alt])]);
    expect(sum(play(5, 15))).toBe(sum(play(5, 15)));
  });
  it('every command in every state answers without breaking anything', () => {
    const w = new World(scenario({ minutes: 25, seed: 3 }), 3), a = new Autopilot(w);
    let n = 0;
    while (!w.over && w.time < 1500) {
      w.step(); a.step();
      if (Math.round(w.time / STEP) % 400) continue;
      for (const p of [...w.planes]) for (const c of commandsFor(w, p)) {
        if (w.random.chance(0.9)) continue;
        const pick = c.opens === 'exits' ? w.exits(p)[0]?.id : c.opens === 'routes' ? w.taxiChoices(p).at(-1)?.id : undefined;
        if (!commandsFor(w, p).some((d) => d.id === c.id)) continue;
        give(w, p, c.id, pick); n++;
        for (const v of [p.x, p.z, p.v, p.alt]) expect(Number.isFinite(v)).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(20);
  });
});

describe('an open shift', () => {
  it('ends at the third close call, not before', () => {
    const w = new World(empty({ lives: 3 })), warn = (w as unknown as { warn(k: string, p: string[], t: string, n: number): void }).warn.bind(w);
    warn('conflict', ['A', 'B'], 'x', -80); warn('conflict', ['A', 'B'], 'the same pair again', -80); warn('wake', ['A', 'C'], 'x', -40); expect(w.over).toBeNull();
    warn('conflict', ['B', 'C'], 'x', -80); expect(w.over).toBe('relieved');
  });
  it('never ends that way in a timed shift', () => {
    const w = new World(empty()), warn = (w as unknown as { warn(k: string, p: string[], t: string, n: number): void }).warn.bind(w);
    for (let i = 0; i < 9; i++) warn('conflict', [`A${i}`, 'B'], 'x', -80); expect(w.over).toBeNull();
  });
  it('follows the picks', () => {
    const rush = openShift({ traffic: 'rush', sky: 'fog', hour: 'night' }), light = openShift({ traffic: 'light', sky: 'clear', hour: 'morning' });
    expect(rush.arrivals[0]).toBeLessThan(light.arrivals[0]); expect(rush.fog).toBeGreaterThan(light.fog); expect(rush.slot).not.toBe(light.slot); expect(openShift({ ...OPEN, traffic: 'steady' }).slot).toBe('open-shift'); expect(openShift(OPEN).lives).toBeUndefined(); expect(rush.lives).toBe(3);
  });
  it('counts one incident that breaks two rules as one close call, and nothing after the end', () => {
    const w = new World(empty({ lives: 1 })), warn = (w as unknown as { warn(k: string, p: string[], t: string, n: number): void }).warn.bind(w), two = new World(empty({ lives: 3 })), both = (two as unknown as { warn: typeof warn }).warn.bind(two);
    both('conflict', ['A', 'B'], 'x', -80); both('wake', ['B', 'A'], 'x', -40); expect(two.stats.conflicts).toBe(1);
    warn('conflict', ['A', 'B'], 'x', -80); const score = w.score; warn('conflict', ['C', 'D'], 'x', -80); expect(w.stats.conflicts).toBe(1); expect(w.score).toBe(score);
  });
  it('has no clock in an open shift', () => { expect(openShift(OPEN).minutes).toBe(Infinity); });
  it('refuses a damaged saved pick', () => { for (const bad of [null, 3, {}, { ...OPEN, sky: 'toString' }, { ...OPEN, traffic: ['steady'] }]) expect(isOpenShift(bad)).toBe(false); expect(isOpenShift(OPEN)).toBe(true); });
});

it('nobody waits where a wide jet turning into gate 48 swings its wing', () => {
  // a 757 held there and a 777 turning in once stopped each other for good
  expect(CONFLICTS.get('n:n48')).toContain('n:n49'); expect(CONFLICTS.get('n:n49')).toContain('n:n48');
});
