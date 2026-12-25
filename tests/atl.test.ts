// Atlanta's north side, and the assistant who has its ground.
import { beforeAll, describe as group, expect, it } from 'vitest';
import voices from '../public/voices-atl/index.json';

process.env.AIRPORT = 'katl';
const load = async () => ({
  net: await import('../src/sim/network.ts'), ...(await import('../src/sim/world.ts')), ...(await import('../src/sim/autopilot.ts')), ...(await import('../src/sim/assistant.ts')), ...(await import('../src/sim/scenario.ts')), ...(await import('../src/sim/traffic.ts')),
  ...(await import('../src/sim/exits.ts')), ...(await import('../src/sim/forecast.ts')), ...(await import('../src/commands/commands.ts')), words: await import('../src/audio/phrases.ts'), clear: await import('../src/render/clear.ts'), site: await import('../src/render/site.ts'), lights: await import('../src/render/lights.ts'), tell: await import('../src/ui/describe.ts'),
});
let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); }, 30000);
const shift = (id: string, more = {}) => ({ ...m.SCENARIOS.find((s) => s.id === id)!, minutes: Infinity, lives: Infinity, ...more });

group('the airport', () => {
  it('has two parallel runways, 1,000 ft apart', () => {
    expect(m.net.LINES.map((l) => l.id).sort()).toEqual(['08L/26R', '08R/26L']); for (const l of m.net.LINES) expect(m.net.crossings(l)).toHaveLength(0);
    expect(m.net.lineNamed('08L/26R').length / 0.3048).toBeCloseTo(9000, -2);
  });
  it('lands on the outer one and leaves from the inner one, both ways round', () => {
    expect(m.net.FLOWS.west).toMatchObject({ arrive: ['26R'], depart: ['26L'] }); expect(m.net.FLOWS.east).toMatchObject({ arrive: ['08L'], depart: ['08R'] });
  });
  it('has its gates on paving', () => { for (const s of Object.values(m.net.STANDS)) expect(m.clear.paved(...s.stop), s.id).toBe(true); });
  it('has no light mast where a wing goes', () => { for (const [x, , z] of m.lights.MASTS) expect(m.clear.clearOfWings(x, z, 3), `${x},${z}`).toBe(true); });
});

group('the day', () => {
  it('is mostly Delta, and no more than one runway each way can take', () => {
    expect(m.FLIGHTS.length).toBeGreaterThan(800); expect(m.FLIGHTS.filter((f) => f.paint === 'DAL').length / m.FLIGHTS.length).toBeGreaterThan(0.6);
    for (const arrival of [true, false]) for (let h = 0; h < 24; h++) expect(m.FLIGHTS.filter((f) => f.arrival === arrival && Math.floor(f.at / 3600) === h).length, `${h}:00`).toBeLessThan(42);
  });
  it('plays every shift without two planes touching, and says nothing nobody recorded', () => {
    const { bank, pieces } = m.words;
    for (const s of m.SCENARIOS) {
      const w = new m.World({ ...s, minutes: Infinity, lives: Infinity }), pilot = new m.Autopilot(w), help = new m.Assistant(w, s.id === 'atl-bank' ? 'off' : 'ground');
      for (let i = 0; i < 12 * 60 * 20; i++) { w.step(); help.step(); pilot.step(); if (i % 400 === 0) for (const p of w.planes) expect(Object.values(m.tell.describe(p)).join(' ')).not.toMatch(/NaN|undefined|\.[ns]\b/); }
      expect(w.over, s.id).not.toBe('crash'); expect(w.stats.landed + w.stats.departed, s.id).toBeGreaterThan(5);
      for (const l of w.radio) { const p = pieces(l.text, l.from, l.plane); expect(p, l.text).not.toBeNull(); for (const q of p!) if (!q.flight) expect(bank(l.from).has(q.key), `${l.text}: ${q.key}`).toBe(true); }
    }
  }, 90000);
  it('has every flight and word recorded', () => {
    const { banks, flights } = voices as unknown as { banks: Record<string, Record<string, number[]>>; flights: Record<string, number[][]> };
    for (const b of m.words.BANKS) for (const k of m.words.bank(b.side).keys()) expect(banks[b.voice]?.[k], `${b.voice} ${k}`).toBeDefined();
    for (const id of m.words.CALLSIGNS) expect(flights[id], id).toHaveLength(3);
  });
});

group('two lined up, one behind the other', () => {
  it('advises the first to go and the second to wait', () => {
    const w = new m.World(shift('atl-peach'), 4), help = new m.Assistant(w, 'landings'), on = () => w.planes.filter((p) => p.phase === 'entering' || p.phase === 'lined');
    for (let i = 0; i < 20 * 60 * 20 && on().length < 2; i++) { w.step(); help.step(); if (w.over) w.keepOn(); const p = w.planes.find((q) => q.phase === 'holding' && q.rwy === '26L'); if (p) m.give(w, p, 'lineup'); }
    for (let i = 0; i < 60 * 20; i++) w.step(); const [first, second] = on().sort((a, b) => a.x - b.x); expect(second).toBeDefined();
    expect(m.fitNow(w, first!)?.reason).not.toMatch(/ahead on the runway/); expect(m.fitNow(w, second!)?.reason).toBe(`Wait: ${first!.id} is ahead on the runway`);
  }, 60000);
});

group('the assistant', () => {
  const RUNWAY = new Set(['holding', 'lined']);
  it('is there from the start here', () => { expect(m.USUAL).toBe('ground'); });
  it('sends everybody on their way, and leaves landings, takeoffs and crossings alone', () => {
    const w = new m.World(shift('atl-bank'), 4), help = new m.Assistant(w, 'ground'); let sent = 0; const seen = new Set<string>();
    for (let i = 0; i < 9 * 60 * 20; i++) {
      w.step(); help.step(); if (w.over) w.keepOn();
      for (const p of w.planes) {
        if (p.phase === 'final' && !seen.has(p.id)) expect(p.cleared, p.id).toBe(false);
        expect(p.crossTo, p.id).toBeFalsy(); if (RUNWAY.has(p.phase)) expect(p.takeoff, p.id).toBe(false);
        if (p.phase === 'taxiOut' && !seen.has(p.id)) { seen.add(p.id); sent++; }
      }
    }
    expect(sent).toBeGreaterThan(5); expect(w.planes.filter((p) => p.phase === 'ready' && p.delay < -3)).toEqual([]);
    expect(w.radio.some((l) => l.from === 'pilot' && /ready to taxi|taxi to gate/.test(l.text))).toBe(false);
  }, 60000);
  it('takes the landings too when asked, but still no takeoff', () => {
    const w = new m.World(shift('atl-peach'), 4), help = new m.Assistant(w, 'landings');
    for (let i = 0; i < 14 * 60 * 20; i++) { w.step(); help.step(); if (w.over) w.keepOn(); for (const p of w.planes) if (RUNWAY.has(p.phase)) expect(p.takeoff, p.id).toBe(false); }
    expect(w.stats.landed).toBeGreaterThan(2);
  }, 60000);
  it('does nothing when it is off, and pilots ask again', () => {
    const w = new m.World(shift('atl-peach'), 4), help = new m.Assistant(w, 'off'); for (let i = 0; i < 6 * 60 * 20; i++) { w.step(); help.step(); if (w.over) w.keepOn(); }
    expect(w.planes.some((p) => p.phase === 'ready' && !p.routed)).toBe(true); expect(w.radio.some((l) => /ready to taxi/.test(l.text))).toBe(true);
  }, 60000);
  it('sends arrivals another way when planes pile up at one crossing', () => {
    const w = new m.World(shift('atl-bank'), 6), help = new m.Assistant(w, 'landings'), at = new Set<string>();
    for (let i = 0; i < 25 * 60 * 20; i++) { w.step(); help.step(); if (w.over) w.keepOn(); for (const p of w.planes) if (p.arrival && p.drive && p.routed) { const n = m.crossingAhead(p); if (n) at.add(n.id); else if (p.phase === 'taxiIn' && p.drive.route && !p.drive.route.crosses && p.z < -100) at.add('round'); } }
    expect(at.size).toBeGreaterThan(1); expect(w.radio.some((l) => l.from === 'ground' && /waiting to cross/.test(l.text))).toBe(true);
  }, 90000);
});
