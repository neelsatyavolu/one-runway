import { describe, expect, it } from 'vitest';
import { commandsFor, give } from '../src/commands/commands.ts';
import { SCENARIOS, type Scenario } from '../src/sim/scenario.ts';
import type { Plane } from '../src/sim/plane.ts';
import { WAYS } from '../src/sim/approach.ts';
import { World } from '../src/sim/world.ts';

const world = (over: Partial<Scenario>) => { const w = new World({ ...SCENARIOS[1]!, parked: 0, arrivals: [1e9, 1e9], departures: [1e9, 1e9], minutes: 600, ...over }); (w.traffic as unknown as { nextArrival: number }).nextArrival = 1e9; return w; };
const run = (w: World, until: () => boolean, most = 900) => { const end = w.time + most; while (!until() && w.time < end && !w.over) w.step(); return until(); };
const landing = (stand: string, over: Partial<Scenario> = {}) => { const w = world(over), p = w.newPlane('SWA100', 'SWA', 'b738', true, stand, 400); w.addArrival(p, WAYS['27']![0]!, 18500); give(w, p, 'land'); return { w, p }; };
const leaving = (stand: string, over: Partial<Scenario> = {}, type = 'b738') => { const w = world(over), p = w.newPlane('SWA200', 'SWA', type, false, stand, 0); w.addAtGate(p); return { w, p }; };
const can = (w: World, p: Plane, id: string) => commandsFor(w, p).some((c) => c.id === id);
/** Every turning-off plane keeps going away from the runway. */
const away = (w: World, p: Plane, seconds: number) => { let far = Math.abs(p.z); const end = w.time + seconds; while (w.time < end) { w.step(); expect(Math.abs(p.z)).toBeGreaterThan(far - 3); far = Math.max(far, Math.abs(p.z)); } };

describe('orders given late', () => {
  for (const from of [3, 25, 50, 68]) it(`a taxi route given ${from} m off the centreline never turns a landed plane back`, () => {
    const { w, p } = landing('112');
    expect(run(w, () => p.phase === 'rollout' && Math.abs(p.z) > from || p.phase === 'taxiIn')).toBe(true);
    const list = w.taxiChoices(p); expect(list.length).toBeGreaterThan(0); expect(give(w, p, 'taxi', list[0]!.id).ok).toBe(true);
    away(w, p, 12); expect(run(w, () => p.phase === 'parked')).toBe(true);
  });
  it('neither does being told to hurry, and the exit can no longer change', () => {
    const { w, p } = landing('112'); run(w, () => p.phase === 'rollout' && Math.abs(p.z) > 12);
    expect(can(w, p, 'exit')).toBe(false); give(w, p, 'expedite'); away(w, p, 6);
  });
  it('a pilot who picks another exit drops the route from the old one', () => {
    const { w, p } = landing('112'); run(w, () => p.phase === 'final'); give(w, p, 'taxi', w.taxiChoices(p)[0]!.id);
    const was = p.exit!; w.usualExit = () => (was === 'B7' ? 'B9' : 'B7'); w.blocks.blocker = () => 'SWA9'; // a plane has stopped behind the first one
    run(w, () => p.phase === 'rollout'); expect(p.exit).not.toBe(was);
    expect(w.chosenIn.has(p.id)).toBe(false); expect(p.routed).toBe(false);
  });
  it('an exit asked for by itself is given up too when someone has stopped in it, not when they are only passing', () => {
    for (const v of [0, 12]) {
      const { w, p } = landing('112'); run(w, () => p.phase === 'final'); const [a, b] = w.exits(p, 2.4).slice(-2).map((e) => e.id) as [string, string]; expect(give(w, p, 'exit', a).ok).toBe(true);
      const q = w.newPlane('SWA9', 'SWA', 'b738', true, '110', 0); q.v = v;
      const find = w.plane.bind(w); w.plane = (id) => (id === 'SWA9' ? q : find(id)); w.usualExit = () => b; w.blocks.blocker = () => 'SWA9';
      run(w, () => p.phase === 'rollout'); expect(p.exit).toBe(v ? a : b);
    }
  });
  it('a plane on the runway does not wait for its exit behind one still in the air', () => {
    const { w, p } = landing('112'); run(w, () => p.phase === 'rollout'); const q = w.newPlane('SWA101', 'SWA', 'b738', true, '113', 400), line = `n:H:${p.exit!}`; w.addArrival(q, WAYS['27']![0]!, 18500);
    q.phase = 'final'; q.cleared = true; q.exit = p.exit; q.air!.s = q.air!.threshold - 2000;
    expect(w.kept(line, p.id)).toBeUndefined(); expect(w.kept(line, 'SWA999')).toBe(p.id);
    p.exit = null; expect(w.kept(line, 'SWA999')).toBe(q.id); // the one in the air still keeps it free of everybody else
  });
  it('a route picked on final is kept, with its exit, though the pilot would have liked another', () => {
    const { w, p } = landing('112'); run(w, () => p.phase === 'final'); give(w, p, 'taxi', w.taxiChoices(p)[0]!.id);
    const was = p.exit!; w.usualExit = () => (was === 'B7' ? 'B9' : 'B7');
    run(w, () => p.phase === 'rollout'); expect(p.exit).toBe(was); expect(p.routed).toBe(true);
  });
  it('a takeoff cancelled at the hold line leaves the plane at the hold line', () => {
    const { w, p } = leaving('112'); run(w, () => p.phase === 'ready' && can(w, p, 'taxi') && p.delay < 0); give(w, p, 'taxi');
    expect(run(w, () => p.phase === 'holding')).toBe(true); const at = [p.x, p.z];
    give(w, p, 'takeoff'); w.step(); w.step(); expect(p.phase).toBe('entering'); give(w, p, 'cancel');
    for (let i = 0; i < 600; i++) w.step();
    expect(p.phase).toBe('holding'); expect(Math.hypot(p.x - at[0]!, p.z - at[1]!)).toBeLessThan(2); expect(w.onRunway(p)).toBe(false);
    give(w, p, 'takeoff'); expect(run(w, () => p.phase === 'climb')).toBe(true);
  });
  it('nor does it creep over the line when it is sent off and called back again and again', () => {
    const { w, p } = leaving('112'); run(w, () => p.phase === 'ready' && can(w, p, 'taxi') && p.delay < 0); give(w, p, 'taxi'); run(w, () => p.phase === 'holding'); const at = [p.x, p.z];
    for (let n = 0; n < 5 && p.phase === 'holding'; n++) { give(w, p, 'takeoff'); run(w, () => (p.phase as string) === 'entering' && p.drive!.s >= 1.4, 20); give(w, p, 'cancel'); for (let i = 0; i < 200; i++) w.step(); if (p.phase === 'holding') expect(Math.hypot(p.x - at[0]!, p.z - at[1]!)).toBeLessThan(5); }
    expect(run(w, () => p.phase === 'lined')).toBe(true); // in the end it was on its way: it lines up and waits
  });
});

it('a game saved by an older version, which kept no list of who is on a runway now, closes what was open', () => {
  const { w, p } = leaving('112'); run(w, () => p.phase === 'ready' && can(w, p, 'taxi') && p.delay < 0); give(w, p, 'taxi'); run(w, () => p.phase === 'holding'); give(w, p, 'takeoff'); run(w, () => p.phase === 'roll');
  const mine = () => w.uses.filter((u) => u.plane === p.id); expect(mine().map((u) => u.to)).toEqual([null]);
  (w as unknown as { using: Map<string, unknown> }).using.clear(); w.resume(); run(w, () => p.phase === 'climb' && !w.onRunway(p)); for (let i = 0; i < 40; i++) w.step();
  expect(mine().length).toBe(1); expect(mine()[0]!.to).not.toBeNull();
});
describe('crossing the runway', () => {
  it('a departure waits for leave to cross, crosses, and goes on to its hold line', () => {
    const { w, p } = leaving('G1', { runway: '09' }, 'c68a'); expect(run(w, () => p.phase === 'ready' && p.delay < 0)).toBe(true);
    const over = w.taxiChoices(p).find((c) => /B10/.test(c.target)); expect(over).toBeDefined(); give(w, p, 'taxi', over!.id);
    let touched = false; run(w, () => { touched ||= w.onRunway(p); return can(w, p, 'cross') && p.v < 0.1 && p.waiting > 5; }, 600);
    expect(touched).toBe(false); expect(p.phase).toBe('taxiOut'); expect(can(w, p, 'cross')).toBe(true);
    give(w, p, 'cross'); expect(run(w, () => p.phase === 'taxiOut')).toBe(true); expect(run(w, () => p.phase === 'holding')).toBe(true); expect(w.onRunway(p)).toBe(false);
  });
  it('is not offered to a plane that has no route yet', () => {
    const { w, p } = landing('G1'); run(w, () => p.phase === 'final'); p.exit = 'B7'; p.exitChosen = true;
    expect(run(w, () => p.phase === 'taxiIn')).toBe(true); if (!p.routed) expect(can(w, p, 'cross')).toBe(false);
  });
});
it('a plane that helps itself to a route stops with its nose behind the hold line', () => {
  const { w, p } = leaving('112', { assist: true }); expect(run(w, () => p.phase === 'holding')).toBe(true);
  expect(p.drive!.path.length - p.drive!.s).toBeGreaterThan(p.type.nose);
});

it('nobody pulls out in front of a plane that is lined up and cleared, still spooling up', () => {
  const { w, p } = leaving('112', { runway: '27' }), q = w.newPlane('SWA300', 'SWA', 'b738', false, '118', 0); w.addAtGate(q);
  const to = (x: Plane, spot: string) => { run(w, () => x.phase === 'ready' && x.delay < 0); give(w, x, 'taxi', w.taxiChoices(x).find((c) => c.target.endsWith(spot))!.id); return run(w, () => x.phase === 'holding'); };
  expect(to(p, 'B1')).toBe(true); expect(to(q, 'B4')).toBe(true);
  give(w, p, 'lineup'); expect(run(w, () => p.phase === 'lined')).toBe(true); give(w, p, 'takeoff'); give(w, q, 'takeoff');
  expect(run(w, () => p.phase === 'climb')).toBe(true); expect(w.over).toBeFalsy(); expect(w.onRunway(q) && q.x < p.x).toBe(false);
});

it('a route given in a fast turn-off does not make the plane brake', () => {
  const { w, p } = landing('112'); run(w, () => p.phase === 'final'); p.exit = 'B7'; p.exitChosen = true;
  run(w, () => p.phase === 'rollout' && Math.abs(p.z) > 8); const v = p.v, limit = p.drive!.limits[p.drive!.path.indexAt(p.drive!.s)]!;
  give(w, p, 'taxi', w.taxiChoices(p)[0]!.id); expect(p.drive!.limits[0]!).toBeGreaterThan(Math.min(v, limit) - 1.5);
});
it('turning in twice changes nothing the second time, and new arrivals keep coming', () => {
  const w = world({}), p = w.newPlane('SWA100', 'SWA', 'b738', true, '112', 400); w.addArrival(p, WAYS['27']![0]!);
  run(w, () => can(w, p, 'extend') && (p.air!.flown ?? 0) + p.air!.s > 2500); give(w, p, 'extend'); expect((p.air!.flown ?? 0) + p.air!.s).toBeGreaterThan(2400);
  give(w, p, 'turn'); expect(can(w, p, 'turn')).toBe(false);
});
it('one long breach of the spacing is one close call', () => {
  const w = world({}); let n = 0; for (let i = 0; i < 800; i++) { w.time += 0.25; w.warn('conflict', ['A', 'B'], 'x', -80, 90); n = w.stats.conflicts; } expect(n).toBe(1);
  w.time += 120; w.warn('conflict', ['A', 'B'], 'x', -80, 90); expect(w.stats.conflicts).toBe(2);
});
it('a plane that has just left flies on the same way when the runway turns round', () => {
  const { w, p } = leaving('112', { runway: '27', switchAt: 5 }); run(w, () => p.phase === 'ready' && p.delay < 0); give(w, p, 'taxi'); run(w, () => p.phase === 'holding'); give(w, p, 'takeoff');
  expect(run(w, () => w.end === '09')).toBe(true); expect(p.phase).toBe('climb'); expect(w.onRunway(p)).toBe(false); const h = p.h, x = p.x;
  run(w, () => false, 60); expect(p.x).toBeLessThan(x); expect(Math.cos(p.h - h)).toBeGreaterThan(-0.2);
});

describe('expedite', () => {
  const off = (hurry: boolean) => { const { w, p } = landing('112'); run(w, () => p.phase === 'rollout'); p.exitChosen = true; const at = w.time, exit = p.exit; if (hurry) give(w, p, 'expedite'); run(w, () => p.phase === 'taxiIn'); expect(p.exit).toBe(exit); return w.time - at; };
  it('gets a plane off the runway sooner at the exit it was given', () => { expect(off(true)).toBeLessThan(off(false) - 3); });
  const home = (hurry: boolean) => {
    const { w, p } = landing('112'); run(w, () => p.phase === 'taxiIn'); give(w, p, 'taxi', w.taxiChoices(p)[0]!.id); if (hurry) { expect(can(w, p, 'expedite')).toBe(true); give(w, p, 'expedite'); expect(can(w, p, 'expedite')).toBe(false); }
    const at = w.time; let top = 0, hard = 0; expect(run(w, () => { top = Math.max(top, p.v); hard = Math.max(hard, -(p.pull ?? 0)); return p.phase === 'parked'; })).toBe(true); expect(hard).toBeLessThan(1.8); return { took: w.time - at, top };
  };
  it('makes a taxiing plane go faster all the way to its gate, without slamming on the brakes', () => { const a = home(false), b = home(true); expect(b.took).toBeLessThan(a.took - 8); expect(b.top).toBeGreaterThan(a.top + 2); });
  it('is over at the runway: it does not turn a normal takeoff into an immediate one', () => {
    const { w, p } = leaving('112'); run(w, () => p.phase === 'ready' && p.delay < 0); give(w, p, 'taxi', w.taxiChoices(p)[0]!.id); run(w, () => p.phase === 'taxiOut'); give(w, p, 'expedite'); expect(p.hustle).toBe(true);
    expect(run(w, () => p.phase === 'holding')).toBe(true); expect(p.hustle).toBe(false);
  });
});
