// The rules of the air and the runway, checked four times a second.
import { NM, wakeMiles, isHeavy } from './aircraft.ts';
import { milesOut } from './approach.ts';
import { type RunwayEnd, beside, crossings, lineOf, onLine } from './network.ts';
import { willCross } from './crossing.ts';
import { AIRBORNE, type Plane } from './plane.ts';
import type { Alert, World } from './world.ts';

/** Looks over the traffic: what is too close now, and what each breach costs. */
export function watch(w: World): Alert[] {
  const alerts = w.flow.arrive.flatMap((end) => wayDown(w, end));
  // loose traffic in the air: go-arounds and departures
  const up = w.planes.filter((p) => AIRBORNE.has(p.phase) && p.alt > 5), onLines = (a: Plane, b: Plane) => beside(lineOf(a.rwy), lineOf(b.rwy)) && [[a, b], [b, a]].every(([p, q]) => w.across(p!) * Math.sign(onLine(lineOf(p!.rwy), ...lineOf(q!.rwy).origin)[1]) < 90); // side by side, neither over towards the other
  for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) {
    const a = up[i]!, b = up[j]!;
    const flat = Math.hypot(a.x - b.x, a.z - b.z);
    if (flat < 900 && Math.abs(a.alt - b.alt) < 150 && !onLines(a, b)) {
      alerts.push({ planes: [a.id, b.id], text: `${a.id} and ${b.id}: too close`, severe: true });
      w.warn('conflict', [a.id, b.id], `${a.id} and ${b.id}: near miss`, -150, 90);
    }
  }
  for (const m of w.meetings.all) if (!m.giving) alerts.push({ planes: [...m.pair], text: `${m.pair[0]} and ${m.pair[1]} will meet: hold one of them`, severe: w.meetings.left(m) < 10 });
  return alerts;
}
/** The planes coming down to one runway. */
function wayDown(w: World, end: RunwayEnd): Alert[] {
  const alerts: Alert[] = [];
  const final = w.planes.filter((p) => p.rwy === end && (p.phase === 'final' || p.phase === 'pattern') && p.air && p.air.threshold - p.air.s < 15000 && Math.abs(w.across(p)) < 900)
    .sort((a, b) => (a.air!.threshold - a.air!.s) - (b.air!.threshold - b.air!.s));
  for (let i = 1; i < final.length; i++) {
    const a = final[i - 1]!, b = final[i]!;
    const miles = (b.air!.threshold - b.air!.s - a.air!.threshold + a.air!.s) / NM, need = wakeMiles(a.type.wake, b.type.wake);
    if (miles < need * 0.8) {
      alerts.push({ planes: [b.id, a.id], text: `${b.id} is ${miles.toFixed(1)} nm behind ${a.id}, needs ${need}`, severe: miles < 2 });
      if (miles < 2) w.warn('conflict', [a.id, b.id], `${b.id} and ${a.id}: too close on final`, -80, 90);
      else if (isHeavy(a.type.wake) || a.type.wake === 'b757') if (miles < need * 0.65) w.warn('wake', [a.id, b.id], `${b.id} in the wake of ${a.id}`, -60, 120);
    }
  }
  const first = final.find((p) => p.phase === 'final');
  if (first) {
    const out = milesOut(first), on = w.occupants(first).filter((q) => q.phase !== 'roll');
    const block = on.find((q) => !(q.phase === 'rollout' && q.v > 20 && out > 1.2));
    if (block && out < 1.9) alerts.push({ planes: [first.id, block.id], text: `${block.id} on the runway, ${first.id} ${out.toFixed(1)} nm out`, severe: out < 1 });
    const l = lineOf(end), roll = crossings(l).length ? w.planes.find((q) => !q.arrival && willCross(q, l)) : undefined;
    if (roll && out < 1.1) alerts.push({ planes: [first.id, roll.id], text: `${roll.id} is crossing ahead of ${first.id}, ${out.toFixed(1)} nm out`, severe: out < 0.7 });
  }
  return alerts;
}
