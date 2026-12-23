// Plays as someone who does just what the card advises for departures, and counts what that costs. Usage: advice.ts [seeds] [seconds between looks]
import { give } from '../src/commands/commands.ts';
import { Game } from '../src/game.ts';
import { Autopilot } from '../src/sim/autopilot.ts';
import { fitNow } from '../src/sim/forecast.ts';
import type { Plane } from '../src/sim/plane.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import type { World } from '../src/sim/world.ts';

const EVERY = Number(process.argv[3]) || 1; // seconds between looks
/** The plain controller, but every word to a departure at the runway comes from the card. */
class Trusting extends Autopilot {
  private told = 0; private readonly w: World; readonly spare = new Map<string, string>();
  constructor(w: World) { super(w); this.w = w; }
  override step(): void {
    const w = this.w, hold = w.planes.filter((p) => ['holding', 'lined', 'entering'].includes(p.phase)), was = hold.map((p) => p.phase);
    for (const p of hold) (p as { phase: string }).phase = 'gate'; // the plain controller must not see them
    super.step(); hold.forEach((p, i) => { (p as { phase: string }).phase = was[i]!; });
    if (w.time - this.told < EVERY) return; this.told = w.time;
    for (const p of hold.sort((a, b) => a.since - b.since) as Plane[]) {
      if (p.takeoff) continue; const f = fitNow(w, p), quick = fitNow(w, p, true);
      if (f?.ok) { this.spare.set(p.id, `go ${Math.round(f.spare)}`); give(w, p, 'takeoff'); return; }
      if (f?.lineUp && p.phase === 'holding') { this.spare.set(p.id, `lineup next ${Math.round(quick?.spare ?? 0)}`); give(w, p, 'lineup'); return; }
      if (f?.quick) { this.spare.set(p.id, `quick ${Math.round(quick!.spare)}`); give(w, p, 'immediate'); return; }
    }
  }
}
const seeds = Number(process.argv[2] ?? 12), show = process.argv.includes('-v'); let bad = 0, out = 0, gap = 0;
for (const s of SCENARIOS) for (let k = 0; k < seeds; k++) {
  const g = new Game({ ...s, minutes: Math.min(s.minutes, 24), lives: Infinity }, false, k ? k * 13 : s.seed), w = g.world, a = new Trusting(w);
  while (!w.over) { w.step(); a.step(); }
  out += w.stats.departed; gap += w.events.filter((e) => e.kind === 'gap').length;
  for (const e of w.events) if (e.points <= -60 && e.kind !== 'curfew' && /on the runway|landed|rolled|collided/.test(e.text)) { bad++; if (show || !k) console.log(s.id, k, Math.round(e.at), e.text, e.points, '|', [...new Set([...e.planes, ...(e.text.match(/[A-Z]{3}\d+/g) ?? [])])].map((id) => `${id}: ${a.spare.get(id) ?? '-'}`).join(', ')); }
}
console.log({ departures: out, blamed: bad, gapBonuses: gap });
