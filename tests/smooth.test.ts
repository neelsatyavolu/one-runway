// Planes may not jump or snap: measured on every step of whole shifts.
import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/sim/autopilot.ts';
import { wrap } from '../src/sim/geom.ts';
import { STANDS } from '../src/sim/network.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

interface Worst { jump: number; spin: number; kick: number; bank: number; nod: number; jolt: number; who: string }
/** By phase: metres moved beyond what its speed explains, turn rate (deg/s), change of turn rate in one step, roll and pitch rates, and how much harder it pulls or brakes than one step before (m/s2). */
function measure(id: string, seconds: number): Map<string, Worst> {
  const w = new World(SCENARIOS.find((s) => s.id === id)!), pilot = new Autopilot(w), out = new Map<string, Worst>();
  const last = new Map<string, { x: number; z: number; alt: number; h: number; pitch: number; roll: number; v: number; spin: number; pull: number }>();
  const deg = 180 / Math.PI / STEP;
  for (let i = 0; i < seconds / STEP && !w.over; i++) {
    w.step(); pilot.step();
    for (const p of w.planes) {
      const a = last.get(p.id), spin = a ? wrap(p.h - a.h) * deg : 0, pull = a ? (p.v - a.v) / STEP : 0;
      if (a) {
        const m = out.get(p.phase) ?? { jump: 0, spin: 0, kick: 0, bank: 0, nod: 0, jolt: 0, who: '' };
        // the nose swings round the main wheels while pushed back, so measure those
        const wb = p.phase === 'push' || p.phase === 'ready' ? p.type.wheelbase : 0;
        const gone = Math.hypot(p.x - Math.cos(p.h) * wb - a.x + Math.cos(a.h) * wb, p.z - Math.sin(p.h) * wb - a.z + Math.sin(a.h) * wb, p.alt - a.alt), jump = Math.max(0, gone - Math.max(p.v, a.v) * STEP);
        if (jump > m.jump) { m.jump = jump; m.who = `${p.id} ${p.type.id} ${p.stand} t${w.time.toFixed(0)}`; }
        m.spin = Math.max(m.spin, Math.abs(spin)); m.kick = Math.max(m.kick, Math.abs(spin - a.spin));
        m.bank = Math.max(m.bank, Math.abs(p.roll - a.roll) * deg); m.nod = Math.max(m.nod, Math.abs(p.pitch - a.pitch) * deg);
        m.jolt = Math.max(m.jolt, Math.abs(pull - a.pull)); out.set(p.phase, m);
      }
      last.set(p.id, { x: p.x, z: p.z, alt: p.alt, h: p.h, pitch: p.pitch, roll: p.roll, v: p.v, spin, pull });
    }
  }
  return out;
}
describe('motion', () => {
  for (const id of ['bay-breeze', 'turnaround', 'marine-layer', 'last-call']) it(`${id}: nothing jumps or snaps`, () => {
    const all = measure(id, 1300);
    if (process.env.SHOW) for (const [k, m] of all) console.log(id, k.padEnd(9), `jump ${m.jump.toFixed(3)} spin ${m.spin.toFixed(1)} kick ${m.kick.toFixed(1)} bank ${m.bank.toFixed(1)} nod ${m.nod.toFixed(1)}  ${m.who}`);
    for (const [k, m] of all) {
      expect(m.jump, `${k} jump ${m.who}`).toBeLessThan(0.12);
      expect(m.spin, `${k} spin`).toBeLessThan(k === 'push' ? 6 : 25);
      expect(m.kick, `${k} kick`).toBeLessThan(k === 'push' ? 2 : 4);
      expect(m.jolt, `${k} jolt`).toBeLessThan(1); // engines and brakes take hold little by little, and let go before it stands
    }
  });
});

it('a plane stops at its gate straight on its line', () => {
  const w = new World(SCENARIOS.find((s) => s.id === 'bay-breeze')!), pilot = new Autopilot(w), seen = new Set<string>();
  for (let i = 0; i < 1200 / STEP && !w.over; i++) {
    w.step(); pilot.step();
    for (const p of w.planes) if (p.phase === 'parked' && p.since > 1 && !seen.has(p.id)) { seen.add(p.id); expect(Math.abs(wrap(p.h - STANDS[p.stand]!.heading)), `${p.id} ${p.stand}`).toBeLessThan(0.02); }
  }
  expect(seen.size).toBeGreaterThan(3);
});
