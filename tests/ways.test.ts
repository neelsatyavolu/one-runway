// The ways a plane can be sent: all the sensible ones, and any other by pointing at it.
import { describe as group, expect, it } from 'vitest';
import { CODE } from '../src/sim/airport.ts';
import { EDGES, FLOWS, STANDS, edgesAt, isCrossing, leaving, readOut } from '../src/sim/network.ts';
import { everyWay, type From, wayOf, wayThrough } from '../src/sim/ways.ts';
import { Game } from '../src/game.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';

const starts: { from: From; id: string }[] = Object.entries(STANDS).flatMap(([id, s]) => edgesAt(s.node).map((e) => ({ id, from: { from: s.node, heading: leaving(e, s.node), span: 36 } })));
const spots = [...new Set(Object.values(FLOWS).flatMap((f) => f.spots.map((s) => `H:${s.at}`)))];
group('every way', () => {
  it('names each once, goes nowhere twice and can be asked for again by its id', () => {
    for (const { from, id } of starts.filter((_, i) => i % 5 === 0)) for (const to of spots) {
      const l = everyWay(from, to, to); expect(new Set(l.map((c) => c.id)).size, id).toBe(l.length);
      for (const c of l) { expect(new Set(c.route.nodes).size).toBe(c.route.nodes.length); expect(wayOf(from, c.id, to)?.route.length).toBeCloseTo(c.route.length, 3); }
    }
  });
  it('leaves no taxiway out that can be gone by at a reasonable length', () => {
    const missed: string[] = [];
    for (const { from, id } of starts.filter((_, i) => i % 7 === 0)) for (const to of spots) {
      const all = everyWay(from, to, to); if (!all.length) continue; const had = new Set(all.flatMap((c) => c.route.legs.map((l) => l.edge))), best = Math.min(...all.map((c) => c.route.length));
      for (const e of EDGES) { if (had.has(e.index) || e.length < 45 || isCrossing(e)) continue; const w = wayThrough(from, to, to, [e.index]); if (w && !w.route.crosses && w.route.length < best * 1.4) missed.push(`${id} to ${to}: ${e.a}-${e.b} (${e.via})`); }
    }
    expect(missed).toEqual([]);
  }, 30000);
  it('refuses an id that is no way', () => { const { from } = starts[0]!; expect(wayOf(from, `${spots[0]}|1,0,9999`, '')).toBeNull(); expect(wayOf(from, 'nowhere', '')).toBeNull(); });
  if (CODE === 'ksfo') it('goes by M2 from the A and B piers to 01R', () => {
    for (const id of ['A6', 'B15', 'B16', 'B20']) { const s = STANDS[id]!, said = edgesAt(s.node).flatMap((e) => everyWay({ from: s.node, heading: leaving(e, s.node), span: 36 }, 'H:A1', 'A1').map((c) => readOut(c.route.via))); expect(said.some((v) => /^M[35], M2, A1$/.test(v)), `${id}: ${said.join('; ')}`).toBe(true); }
  });
});
group('the list on the card', () => {
  it('offers every place to join the runway, and takes a taxiway pointed at', () => {
    const g = new Game({ ...SCENARIOS.find((s) => s.id === 'open-shift')!, assist: false, lives: Infinity }, false, 3); let sent = 0, own = 0;
    for (let i = 0; i < 20 * 1500 && sent < 6 && !g.world.over; i++) {
      g.world.step(); if (i % 40) continue;
      for (const p of g.world.planes.filter((q) => q.phase === 'ready' || (q.phase === 'taxiIn' && !q.routed))) {
        g.select(p.id); g.run('taxi'); const m = g.menu; if (!m) continue;
        if (!p.arrival) { expect(m.tabs.length).toBeGreaterThan(0); g.tab(1); if (m.tabs.length > 1) expect(g.menu!.tab).not.toBe(m.tab); }
        const shown = new Set(g.menu!.items.flatMap((x) => x.route!.legs.map((l) => l.edge)));
        const other = EDGES.find((e) => { if (shown.has(e.index)) return false; g.point(e.index); return !!g.menu!.hover; });
        if (other) { g.by(other.index); const it = g.menu!.items.at(-1)!; expect(it.detail).toMatch(/^Your way/); expect(it.route!.legs.some((l) => l.edge === other.index)).toBe(true); expect(g.menu!.on).toBe(g.menu!.items.length - 1); own++; }
        const at = g.menu!.items.findLastIndex((x) => !x.blocked), it = g.menu!.items[at]; if (it) { g.choose(at); expect(p.routed, `${p.id} ${it.title}: ${g.lastReply?.reply.text}`).toBe(true); expect(p.drive!.nodes.at(-1)!.id).toBe(it.route!.nodes.at(-1)); sent++; }
      }
    }
    expect(sent).toBeGreaterThan(3); if (CODE !== 'ksan') expect(own).toBeGreaterThan(2); // there the list holds them all
  });
});
