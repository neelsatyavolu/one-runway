import { readFileSync } from 'node:fs';
import { beforeEach, describe as group, expect, it, vi } from 'vitest';
import { Game } from '../src/game.ts';
import { park } from '../src/render/cars.ts';
import { outline } from '../src/render/apron.ts';
import { PALMS, openRoof, underRoofs } from '../src/render/landside.ts';
import { clearOfWings, paved } from '../src/render/clear.ts';
import { MASTS } from '../src/render/lights.ts';
import { EDGES, RUNWAY, STANDS, isCrossing } from '../src/sim/network.ts';

import { type Road, midline, offRoads } from '../src/render/roads.ts';
import { streetLamps } from '../src/render/streets.ts';
import { open } from '../src/ui/ribbon.ts';
import { STORED } from '../src/render/stored.ts';
import { AIRLINES } from '../src/sim/traffic.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';

const roads = JSON.parse(readFileSync('public/world/roads.json', 'utf8')) as Road[];
const things = JSON.parse(readFileSync('public/world/things.json', 'utf8')) as { buildings: { p: number[]; h: number }[] };

group('the runway timeline', () => {
  it('puts a label where no other block covers it', () => {
    expect(open(0, 100, [])).toEqual([0, 100]); expect(open(0, 100, [[-5, 30]])).toEqual([30, 100]); expect(open(0, 100, [[60, 140]])).toEqual([0, 60]);
    expect(open(0, 100, [[40, 50]])).toEqual([50, 100]); expect(open(10, 100, [[0, 200]])).toEqual([10, 10]);
  });
});
group('taxiways', () => {
  it('have pavement under both wheels wherever a plane can taxi', () => {
    const bare: string[] = [];
    for (const e of EDGES.filter((x) => !isCrossing(x))) e.points.slice(1).forEach((b, i) => {
      const a = e.points[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      for (let d = 0; d <= L; d += 5) for (const k of [-9, 9]) { const x = a[0] + ((b[0] - a[0]) * d) / L + nx * k, z = a[1] + ((b[1] - a[1]) * d) / L + nz * k; if (!paved(x, z) && Math.abs(z) > RUNWAY.width / 2) bare.push(`${e.via} ${x | 0},${z | 0}`); }
    });
    expect(bare).toEqual([]);
  });
});
group('roads', () => {
  it('keeps both ends where they join other roads', () => {
    for (const r of roads) { const m = midline(r), n = r.p.length; expect([m[0]![0], m[0]![1]]).toEqual([r.p[0], r.p[1]]); expect([m.at(-1)![0], m.at(-1)![1]]).toEqual([r.p[n - 3], r.p[n - 2]]); }
  });
  it('has no broken points and never strays far from the map', () => {
    for (const r of roads) for (const [x, z, y] of midline(r)) {
      expect(Number.isFinite(x + z + y)).toBe(true);
      let near = Infinity; for (let i = 0; i + 5 < r.p.length; i += 3) { const [ax, az, bx, bz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 3]!, r.p[i + 4]!], L = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)); }
      expect(near).toBeLessThan(14);
    }
  });
  it('lights every street once, with lamps beside the lanes and none crowded together', () => {
    const lamps = streetLamps(roads, () => 0, (x) => x < 0); expect(lamps.length).toBeGreaterThan(3000); expect(lamps.length).toBeLessThan(7000); expect(lamps.every((l) => l.x >= 0)).toBe(true);
    const near = lamps.slice(0, 400); for (const a of near) for (const b of near) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(22.9);
    const [one] = streetLamps([{ p: [0, 0, 0, 200, 0, 0], n: 1, one: false, v: 9 }], () => 5, () => false); expect(one!.y).toBe(5); expect(Math.abs(one!.z)).toBeGreaterThan(3.5); expect(Math.sign(one!.az)).toBe(-Math.sign(one!.z));
  });
  it('knows where a road runs', () => {
    const clear = offRoads([{ p: [0, 0, 0, 100, 0, 0], n: 1, one: false, v: 9 }], () => true, 2);
    expect(clear(50, 0)).toBe(false); expect(clear(50, 5)).toBe(false); expect(clear(50, 9)).toBe(true);
  });
});
group('parked things', () => {
  it('fills a car park the same way every time', () => {
    const lot = { x: 0, z: 0, y: 0, bays: 40, rows: 2, pitch: 2.7, row: 16, full: 0.5 };
    expect(park([lot])).toEqual(park([lot])); expect(park([lot]).length).toBeGreaterThan(20); expect(park([lot]).length).toBeLessThan(60);
  });
  it('finds the solar roofs and sails in front of Terminal 2, with cars under the roofs', () => {
    const kinds = things.buildings.map(openRoof); expect(kinds.filter((k) => k === 'solar').length).toBeGreaterThan(10); expect(kinds.filter((k) => k === 'sail').length).toBeGreaterThan(1);
    expect(underRoofs(things.buildings).length).toBeGreaterThan(150);
  });
  it('stores planes clear of each other, in paint that exists', () => {
    for (const p of STORED) { expect(AIRLINES.find((a) => a.code === p.airline)?.types.some(([t]) => t === p.type.id), p.id).toBe(true); for (const q of STORED) if (p !== q) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan((p.type.span + q.type.span) / 2); }
  });
});
group('choosing a route', () => {
  it('never offers two lines that read the same', () => {
    let menus = 0;
    for (const s of SCENARIOS.slice(1, 4)) { const g = new Game(s); for (let i = 0; i < 20 * 420 && !g.world.over; i++) { g.world.step(); if (i % 100) continue;
      for (const p of g.world.planes) { g.select(p.id); const c = g.commands().find((k) => k.opens === 'routes'); if (!c) continue; g.run(c.id); const t = g.menu?.items.map((m) => `${m.title}|${m.detail}`) ?? []; expect(new Set(t).size, `${p.id}: ${t.join('; ')}`).toBe(t.length); menus++; g.select(null); } } }
    expect(menus).toBeGreaterThan(20);
  });
});
group('what is kept between visits', () => {
  const box = new Map<string, string>();
  beforeEach(() => { box.clear(); vi.resetModules(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) }); });
  const load = () => import('../src/store.ts');
  it('remembers settings, best scores and views', async () => {
    const s = await load(); s.change({ volume: 0.2 }); expect(s.record('bay-breeze', 900)).toBe(true); expect(s.record('bay-breeze', 800)).toBe(false); s.keepView(1, { x: 1, y: 2, z: 3, far: 100, yaw: 0, tilt: 0.3, fov: 45 });
    vi.resetModules(); const t = await load(); expect(t.settings().volume).toBe(0.2); expect(t.best('bay-breeze')).toBe(900); expect(t.views()[1]?.far).toBe(100); expect(t.views()[0]).toBeNull();
  });
  it('starts fresh when what was kept is damaged', async () => {
    box.set('one-runway:1', '{oops'); expect((await load()).settings().volume).toBe(0.6);
    vi.resetModules(); box.set('one-runway:1', '{"views":[{"x":"a"},4,null]}'); expect((await load()).views()).toEqual([null, null, null]);
  });
});

group('what stands on the ground', () => {
  it('keeps light masts clear of planes left for the day', () => {
    for (const p of STORED) for (const [x, , z] of MASTS) expect(Math.hypot(x - p.x + Math.cos(p.h) * p.type.length * 0.4, z - p.z + Math.sin(p.h) * p.type.length * 0.4), `${p.id} ${x},${z}`).toBeGreaterThan(p.type.span / 2 + 2);
  });
  it('keeps light masts and palms out of reach of a wing', () => {
    expect(MASTS.filter(([x, , z]) => !clearOfWings(x, z, 1)).map(([x, , z]) => [x, z])).toEqual([]);
    for (let i = 0; i < PALMS.length; i += 3) expect(clearOfWings(PALMS[i]!, PALMS[i + 2]!, 1)).toBe(true);
    expect(PALMS.length / 3).toBeGreaterThan(40);
  });
  it('knows a gate is not clear', () => { for (const s of Object.values(STANDS)) expect(clearOfWings(...s.stop)).toBe(false); });
});
it('gate lines never run into the next gate', () => {
  for (const s of Object.values(STANDS)) if (s.area !== 'ga') { const runs = outline(s); expect(runs.length, s.id).toBeGreaterThan(0); expect(runs.flat().length, s.id).toBeGreaterThan(40); }
});
