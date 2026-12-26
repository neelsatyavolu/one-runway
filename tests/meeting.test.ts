// Two taxiing planes whose ways cross: the controller holds one, or it costs something.
import { describe as group, expect, it } from 'vitest';
import { commandsFor, give } from '../src/commands/commands.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import type { Meeting } from '../src/sim/meeting.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { restore, snapshot } from '../src/sim/snapshot.ts';
import { touching } from '../src/sim/contact.ts';
import { STEP, World } from '../src/sim/world.ts';

const shift = { ...SCENARIOS.find((s) => s.id === 'open-shift')!, assist: false, lives: Infinity };
/** Plays until two planes are about to meet, with nobody to hold them. */
function met(seed = 3): { w: World; m: Meeting; run: (s: number, until?: () => boolean) => void } {
  const w = new World(shift, seed), a = new Autopilot(w); (a as unknown as { partMeetings(): void }).partMeetings = () => {};
  const run = (s: number, until = () => false) => { for (let t = 0; t < s && !until() && !w.over; t += STEP) { w.step(); a.step(); } };
  run(5400, () => w.meetings.all.length > 0); return { w, m: w.meetings.all[0]!, run };
}
group('two planes whose ways cross', () => {
  it('warns in time, and the one that is held waits and goes on by itself', () => {
    const { w, m, run } = met(); expect(w.meetings.left(m)).toBeGreaterThanOrEqual(9.9);
    const [a, b] = m.pair.map((id) => w.plane(id)!) as [NonNullable<ReturnType<World['plane']>>, NonNullable<ReturnType<World['plane']>>];
    const hold = commandsFor(w, a).find((c) => c.id === 'hold')!; expect(hold.label).toBe(`Hold for ${b.id}`); expect(hold.main).toBe(true);
    give(w, a, 'hold'); const was = w.stats.conflicts; run(1); expect(w.alerts.some((x) => x.text.includes('will meet') && x.planes.includes(a.id))).toBe(false);
    run(150, () => !a.holdPosition); expect(a.holdPosition).toBe(false); expect(w.stats.conflicts).toBe(was);
    expect(w.events.some((e) => e.text === `${a.id} held for ${b.id}`)).toBe(true);
    run(90, () => a.v > 3); expect(a.v).toBeGreaterThan(1);
  });
  it('is a close call, and no collision, when nobody is held', () => {
    let hard = 0;
    for (const seed of [3, 4, 5]) {
      const { w, run } = met(seed); let hit = false; const on = () => w.planes.filter((p) => p.phase === 'taxiIn' || p.phase === 'taxiOut');
      run(1500, () => { if (Math.round(w.time / STEP) % 10 === 0) { const l = on(); hit ||= l.some((p, i) => l.slice(i + 1).some((q) => p.v + q.v > 4 && touching(p, q))); } return hit; });
      expect(hit).toBe(false); hard += w.events.filter((e) => e.text.includes('braked hard for')).length;
    }
    if (shift.name) expect(hard).toBeGreaterThan(0);
  }, 40000);
  it('is left to the crews when somebody else has the ground', () => {
    const w = new World(shift, 3), a = new Autopilot(w); w.helped = true; for (let t = 0; t < 1500; t += STEP) { w.step(); a.step(); expect(w.meetings.all.length).toBe(0); }
  });
  it('is kept with a saved shift', () => {
    const { w } = met(), back = restore(structuredClone(snapshot(w)))!; expect(back.meetings.all.map((m) => m.pair)).toEqual(w.meetings.all.map((m) => m.pair)); expect(back.meetings.all[0]!.ways[0]).toBe(back.plane(back.meetings.all[0]!.pair[0])!.drive);
  });
});
