import { existsSync, readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { commandsFor } from '../src/commands/commands.ts';
import { BANKS, bank, CALLSIGNS, callsign, grouped, pieces } from '../src/audio/phrases.ts';
import { mix, period } from '../src/audio/samples.ts';
import { places } from '../src/audio/places.ts';
import { awake, nightly } from '../src/audio/sound.ts';
import voices from '../public/voices/index.json';
import { Game } from '../src/game.ts';
import { Replay } from '../src/replay.ts';
import { scores, sensible } from '../src/store.ts';
import { TYPES } from '../src/sim/aircraft.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { fitNow, slots } from '../src/sim/forecast.ts';
import { STANDS } from '../src/sim/network.ts';
import { SCENARIOS, scenarioOf } from '../src/sim/scenario.ts';
import { AIRLINES } from '../src/sim/traffic.ts';
import { World } from '../src/sim/world.ts';
import { describe, inBay } from '../src/ui/describe.ts';

const play = (w: World, seconds: number, each: () => void = () => {}) => { const a = new Autopilot(w), end = w.time + seconds; while (w.time < end && !w.over) { w.step(); each(); a.step(); } };

group('files the game asks for', () => {
  const index = JSON.parse(readFileSync('public/liveries/index.json', 'utf8')) as Record<string, Record<string, unknown>>;
  it('has a model, lamp places and both livery sizes for every plane that can appear', () => {
    const lights = JSON.parse(readFileSync('public/models/lights.json', 'utf8')) as Record<string, unknown>;
    for (const a of AIRLINES) for (const t of Object.keys(TYPES)) {
      if (!JSON.stringify(a).includes(`"${t}"`)) continue;
      for (const f of [`models/${t}.flam`, `models/${t}.hi.flam`, `liveries/${t}/${a.code}.webp`, `liveries/${t}/${a.code}.small.webp`]) expect(existsSync(`public/${f}`), f).toBe(true);
      expect(index[t]?.[a.code], `${t} ${a.code}`).toBeDefined(); expect(lights[t], t).toBeDefined();
    }
  });
});

group('what was saved', () => {
  it('ignores settings and scores that make no sense', () => {
    expect(sensible({ volume: 'loud', voice: 7, quality: 'ultra', autoTaxi: 'false', help: { ksan: 'all', kjfk: 'ground' }, folded: 1, mini: 'no', open: 3 })).toEqual(sensible(undefined));
    expect(sensible({ volume: 0, voice: 1, quality: 'low', autoTaxi: true, folded: false })).toMatchObject({ volume: 0, voice: 1, music: 0.5, quality: 'low', help: { ksan: 'ground' }, folded: false });
    expect(sensible({ help: { katl: 'off' } }).help).toEqual({ katl: 'off' });
    expect(scores({ a: 900, b: '99999', c: NaN, d: -1 })).toEqual({ a: 900 }); expect(scores(null)).toEqual({}); expect(scores('x')).toEqual({});
  });
});
group('an old moment', () => {
  it('never runs outside what was recorded, playing or paused', () => {
    const g = new Game({ ...scenarioOf('bay-breeze'), minutes: 2 }); play(g.world, 60, () => g.tape.take(g.world)); const r = new Replay(g, g.tape, 0);
    r.at -= 500; r.tick(0.05); expect(r.at).toBeGreaterThanOrEqual(g.tape.from); r.paused = true; r.at += 5000; r.tick(0.05); expect(r.at).toBe(g.tape.to);
  });
});
group('a shift as the player gets it', () => {
  it('opens with planes on the move and a clean record', () => {
    const g = new Game(scenarioOf('bay-breeze'));
    expect(g.world.score).toBe(0); expect(g.world.events).toHaveLength(0); expect(g.world.clock).toBe(g.world.scenario.start);
    expect(g.world.planes.filter((p) => inBay(p)).length).toBeGreaterThan(2);
  });
  it('ends after the promised minutes', () => {
    const g = new Game({ ...scenarioOf('bay-breeze'), minutes: 3 }); play(g.world, 600);
    expect(g.world.over).toBe('done'); expect(g.world.time - g.world.opened).toBeCloseTo(180, 0);
  });
  it('the lesson starts from the beginning', () => { expect(new Game(scenarioOf('first-light')).world.opened).toBe(0); });
});

group('forecast', () => {
  it('lists the runway in order and never claims a takeoff fits over a landing', () => {
    const w = new World(scenarioOf('bay-breeze')); let seen = 0;
    play(w, 880, () => {
      if (!w.planes.some((p) => p.phase === 'lined' || p.phase === 'holding')) return;
      const s = slots(w); for (let i = 1; i < s.length; i++) expect(s[i]!.from).toBeGreaterThanOrEqual(s[i - 1]!.from);
      for (const p of w.planes) { const f = ['holding', 'lined'].includes(p.phase) && fitNow(w, p); if (!f || !f.ok) continue; seen++; const land = s.find((x) => x.kind === 'land' && x.from > 0); if (land) expect(f.to).toBeLessThanOrEqual(land.from + 1); }
    });
    expect(seen).toBeGreaterThan(0);
  });
});

group('turning the runway round', () => {
  it('empties the old direction, then lands planes the other way', () => {
    const g = new Game({ ...scenarioOf('turnaround'), minutes: 30 }), w = g.world; let west = 0;
    play(w, 1700, () => { for (const p of w.planes) if (p.phase === 'rollout' && w.end === '09' && Math.cos(p.h) > 0.9) west++; });
    expect(w.over).not.toBe('crash'); expect(w.end).toBe('09'); expect(west).toBeGreaterThan(0);
  });
});

group('replay', () => {
  it('puts planes back where they were', () => {
    const g = new Game({ ...scenarioOf('bay-breeze'), minutes: 2 }), a = new Autopilot(g.world), was = new Map<number, [string, number, number][]>();
    while (!g.world.over) { g.tick(0.05); a.step(); const t = Math.round(g.world.time * 20) / 20; was.set(t, g.world.planes.map((p) => [p.id, p.x, p.z])); }
    const at = g.world.opened + 60, r = new Replay(g, g.tape, at); r.tick(0);
    for (const [id, x, z] of was.get(Math.round(r.at * 20) / 20) ?? []) { const p = r.world.plane(id)!; expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(3); }
    expect(was.get(Math.round(r.at * 20) / 20)?.length).toBeGreaterThan(5);
    expect(g.world.time).toBeGreaterThan(at + 50); // the finished shift is untouched
  });
});

group('words', () => {
  it('says callsigns and runways the way they are spoken', () => {
    expect(callsign('SWA3465')).toBe('Southwest thirty-four sixty-five'); expect(callsign('BAW273')).toBe('Speedbird two seventy-three heavy');
    expect([grouped('209'), grouped('1200'), grouped('2000'), grouped('66')]).toEqual(['two oh nine', 'twelve hundred', 'two thousand', 'sixty-six']);
    expect(pieces('SWA3465, runway 27 at B1, taxi via A, A2, B, B1', 'tower', 'SWA3465')!.map((p) => p.key)).toEqual(['tower', 'runway 27 at', 'B1', 'taxi via', 'A', 'A2', 'B', 'B1.']);
  });
  it('has a recording for every word on the radio', () => {
    const index = voices as unknown as { banks: Record<string, Record<string, number[]>>; flights: Record<string, number[][]> };
    for (const b of BANKS) for (const k of bank(b.side).keys()) expect(index.banks[b.voice]?.[k], `${b.voice} ${k}`).toBeDefined();
    for (const id of CALLSIGNS) expect(index.flights[id], id).toHaveLength(3);
    for (const s of SCENARIOS) { const w = new World(s); play(w, 1000, () => {}); for (const l of w.radio) { const p = pieces(l.text, l.from, l.plane); expect(p, l.text).not.toBeNull(); for (const q of p!) if (q.flight) expect(index.flights[q.flight], q.flight).toBeDefined(); else expect(bank(l.from).has(q.key), `${l.text}: ${q.key}`).toBe(true); } }
  }, 30000);
  it('describes every plane in every shift', () => {
    for (const s of SCENARIOS) { const w = new World(s); play(w, 500, () => { if (Math.round(w.time * 20) % 200) return; for (const p of w.planes) { const d = describe(p); expect(d.state.length).toBeGreaterThan(2); expect(`${d.figure}${d.side}`).not.toMatch(/NaN|undefined/); } }); }
  });
  it('every stand has a sign short enough to paint', () => { for (const id of Object.keys(STANDS)) expect(id.length).toBeLessThan(5); });
});

group('found in review', () => {
  it('takes no commands while paused', () => {
    const g = new Game(scenarioOf('bay-breeze'));
    const p = g.world.planes.find((q) => commandsFor(g.world, q).some((c) => !c.opens))!;
    g.select(p.id); g.paused = true;
    g.run(commandsFor(g.world, p).find((c) => !c.opens)!.id);
    expect(g.lastReply).toBeNull();
  });
  it('puts the card away once an order is given, and keeps it when one is refused or a route is still to be chosen', () => {
    const g = new Game(scenarioOf('bay-breeze')), all = () => g.world.planes.flatMap((p) => commandsFor(g.world, p).map((c) => ({ p, c })));
    const { p, c } = all().find((k) => !k.c.opens && !k.c.danger)!;
    g.select(p.id); g.run(c.id); expect(g.selected).toBeNull(); expect(g.done).toBe(true);
    g.select(p.id); expect(g.done).toBe(false);
    for (let i = 0; i < 12000 && !all().some((k) => k.c.opens === 'routes'); i++) g.tick(0.05);
    const q = all().find((k) => k.c.opens === 'routes')!; g.select(q.p.id); g.run(q.c.id);
    expect(g.selected).toBe(q.p.id); expect(g.menu).not.toBeNull();
    g.menu!.items = [{ ...g.menu!.items[0]!, id: 'nowhere' }]; g.choose(0); expect(g.selected).toBe(q.p.id);
    g.select(null); expect(g.done).toBe(false);
  });
  it('never opens a shift on a wreck', () => {
    for (let seed = 1; seed <= 12; seed++) expect(new Game(scenarioOf('turnaround'), false, seed).world.over).toBeNull();
  });
  it('replays without the alarms of the last moment', () => {
    const g = new Game(scenarioOf('bay-breeze'));
    for (let i = 0; i < 200; i++) g.tick(0.05);
    g.world.alerts = [{ planes: ['A', 'B'], text: 'too close', severe: true }];
    const r = new Replay(g, g.tape, g.tape.from);
    expect(r.world.alerts).toEqual([]);
    expect(r.world.planes.map((p) => p.id)).toEqual([...g.tape.shots[0]!.planes.keys()]);
  });
});

group('what a place sounds like', () => {
  const at = (x: number, y: number, z: number, inside = false) => places({ x, y, z, rx: 1, rz: 0, inside }, 0);
  it('has gulls by day only', () => { expect([5, 7, 12, 18, 20, 24, 31].map((h) => awake(h * 3600))).toEqual([false, true, true, true, false, false, true]); });
  it('has crickets by the planting at night', () => {
    expect([12, 18, 20, 24, 29, 31].map((h) => nightly(h * 3600) > 0.5)).toEqual([false, false, true, true, true, false]);
    const at = (z: number, dark: number) => places({ x: 700, y: 4, z, rx: 1, rz: 0, inside: false }, 0, dark).night; expect(at(600, 0)).toBe(0); expect(at(600, 1)).toBeGreaterThan(3 * at(0, 1));
  });
  it('has traffic by the road, water by the bay and wind up high', () => {
    expect(at(1300, 4, 440).road).toBeGreaterThan(5 * at(1300, 4, 0).road); expect(at(500, 3, 700).water).toBeGreaterThan(5 * at(500, 3, 0).water); expect(at(1300, 300, 0).wind).toBeGreaterThan(2 * at(1300, 3, 0).wind);
  });
  it('is hushed inside the tower', () => { expect(at(1497, 41, -358, true).wind).toBeLessThan(at(1497, 41, -358).wind / 2); });
});

group('engines', () => {
  it('whine ahead of the plane, roar behind it, and idle on the ground', () => {
    const at = (n: number, toward: number, gliding = false) => mix({ n, toward, gliding });
    expect(at(1, -1).front).toBeGreaterThan(0.95); expect(at(1, -1).rear).toBeLessThan(0.05); expect(at(1, 1).rear).toBeGreaterThan(0.95);
    expect(at(0.2, 0).idle).toBeGreaterThan(0.95); expect(at(1, 0).idle).toBeLessThan(0.05); expect(at(0.3, -1, true).glide).toBeGreaterThan(0.95);
    const open = mix({ n: 0.8, toward: -1, gliding: false, reverse: 1 }), shut = mix({ n: 0.8, toward: -1, gliding: false, reverse: 0 }); expect(open.rear).toBeGreaterThan(shut.rear + 0.5); // reversers throw the roar forward
    for (let n = 0; n <= 1; n += 0.05) for (const t of [-1, 0, 1]) { const m = at(n, t), power = Object.values(m).reduce((a, g) => a + g * g, 0); expect(power).toBeGreaterThan(0.45); expect(power).toBeLessThan(1.05); } // no hole while spooling
  });
});

group('loops', () => {
  it('are as long in Safari, which leaves padding on, as anywhere else', () => { for (const [plain, padded] of [[9.5, 9.535], [5.1, 5.146], [4.7, 4.728], [5, 5.042], [12.5, 12.539]] as const) { expect(period(plain)).toBeCloseTo(plain - 0.5, 9); expect(period(padded)).toBeCloseTo(plain - 0.5, 9); } });
});
