// What every airport asks of the flights made up for quiet spells. The airport comes from AIRPORT, set before this is loaded.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { restore, snapshot } from '../src/sim/snapshot.ts';
import { EXTRAS, FLIGHTS, type Flight } from '../src/sim/traffic.ts';
import { World } from '../src/sim/world.ts';

const DAY = 86400, near = (a: number, b: number) => Math.abs(((((a - b + DAY / 2) % DAY) + DAY) % DAY) - DAY / 2);
const open = { ...SCENARIOS.find((s) => s.id === 'open-shift')!, lives: Infinity, asScheduled: true };
export function extras(busy: number): void {
  // waits while plenty goes the other way are left alone
  const quiet = (at: number) => FLIGHTS.filter((q) => near(q.at, at) <= 480).length < busy;
  const longest = (all: readonly Flight[], arrival: boolean) => { const t = all.filter((f) => f.arrival === arrival && f.at > 6.5 * 3600 && f.at < 23 * 3600).map((f) => f.at).sort((a, b) => a - b); return Math.max(...t.slice(1).map((x, i) => (quiet((x + t[i]!) / 2) ? x - t[i]! : 0))) / 60; };
  it('have numbers of their own, and planes that are painted', () => {
    const real = new Set(FLIGHTS.map((f) => f.id)), painted = JSON.parse(readFileSync('public/liveries/index.json', 'utf8')) as Record<string, Record<string, unknown>>;
    expect(new Set(EXTRAS.map((f) => f.id)).size).toBe(EXTRAS.length); for (const f of EXTRAS) { expect(real.has(f.id), f.id).toBe(false); expect(painted[f.type]?.[f.paint], `${f.paint} ${f.type}`).toBeDefined(); }
  });
  it('fly routes that airline really has here, but for cargo and private jets', () => {
    const routes = new Set(FLIGHTS.map((f) => `${f.paint} ${f.type} ${f.city} ${f.arrival}`)); for (const f of EXTRAS) if (!/^(FDX|EJA)$/.test(f.paint)) expect(routes.has(`${f.paint} ${f.type} ${f.city} ${f.arrival}`), f.id).toBe(true);
  });
  it('come only when the airport is quiet, and shorten the longest waits', () => {
    for (const f of EXTRAS) expect(FLIGHTS.filter((q) => near(q.at, f.at) <= 480).length, `${f.id} at ${(f.at / 3600).toFixed(2)}`).toBeLessThan(busy);
    for (const arrival of [true, false]) { const was = longest(FLIGHTS, arrival), now = longest([...FLIGHTS, ...EXTRAS], arrival); expect(now).toBeLessThan(was * 0.75); expect(now).toBeLessThanOrEqual(13); }
  });
  it('stay out of the shifts with a pace of their own', () => {
    const ids = new Set(EXTRAS.map((f) => f.id)); for (const s of SCENARIOS.filter((q) => q.id !== 'open-shift')) { const w = new World(s, 1); for (let i = 0; i < 6000; i++) { w.step(); expect(w.planes.some((p) => ids.has(p.id))).toBe(false); } }
  }, 60000);
  it('join a shift that was saved before there were any', () => {
    const s = snapshot(new World({ ...open, start: 5.5 * 3600 }, 1)), nodes = s.nodes.map((n) => (n.k === 'object' && n.of === 'Queue' ? { ...n, v: { ...n.v, list: n.v.list } } : n));
    for (const n of nodes) if (n.k === 'object' && n.of === 'Queue') { const list = nodes[(n.v.list as { r: number }).r] as { k: 'list'; v: { r: number }[] }; list.v = list.v.filter((r) => !(nodes[r.r] as { id?: string }).id?.startsWith('extra:')); }
    const w = restore({ ...s, nodes })!, ids = new Set(EXTRAS.map((f) => f.id)); let seen = 0; for (let i = 0; i < 40 * 60 * 20 && !seen; i++) { w.step(); if (w.over) w.keepOn(); seen += w.planes.filter((p) => ids.has(p.id)).length; } expect(seen).toBeGreaterThan(0);
  }, 60000);
  it('may have changed since a shift was saved', () => {
    const w = new World({ ...open, start: 6 * 3600 }, 2); for (let i = 0; i < 40 * 60 * 20 && !w.planes.some((p) => EXTRAS.some((f) => f.id === p.id)); i++) { w.step(); if (w.over) w.keepOn(); }
    const s = snapshot(w), nodes = s.nodes.map((n) => (n.k === 'fixed' && n.id.startsWith('extra:') ? { ...n, id: `${n.id}-gone` } : n)), back = restore({ ...s, nodes })!; expect(back).not.toBeNull();
    for (let i = 0; i < 20 * 60 * 20; i++) { back.step(); if (back.over) back.keepOn(); } expect(restore(snapshot(back))).not.toBeNull();
  }, 60000);
}
