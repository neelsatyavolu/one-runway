// The assistant: a second controller, who sees to the ground while the player has the runways. It gives every plane its way to taxi and spreads
// those that must cross a runway over the places to do it. Asked to, it brings the landings in as well. Takeoffs and crossings stay the player's.
import { route } from '../commands/commands.ts';
import { CODE } from './airport.ts';
import { Autopilot } from './autopilot.ts';
import { crossingAhead, turnedOff } from './exits.ts';
import { CONNECTORS, type RunwayEnd, lineNamed } from './network.ts';
import type { Plane } from './plane.ts';
import type { Choice } from './routes.ts';
import type { World } from './world.ts';

export const HELP = ['off', 'ground', 'landings'] as const;
export type Help = (typeof HELP)[number];
/** Atlanta is more than one person's work; elsewhere the player may ask for help. */
export const USUAL: Help = CODE === 'katl' ? 'ground' : 'off';

/** Seconds: what one plane already waiting costs the next, what any crossing costs, and how long between two reminders. */
const PER_PLANE = 45, PER_CROSSING = 30, REMIND = 75, MANY = 2, MOST = 6;

export class Assistant {
  help: Help;
  private readonly world: World; private readonly landings: Autopilot; private last = 0; private told = -REMIND;
  constructor(world: World, help: Help) { this.world = world; this.help = help; this.landings = new Autopilot(world); }

  step(): void {
    const w = this.world; w.helped = this.help !== 'off';
    if (this.help === 'off' || w.time - this.last < 1) return;
    this.last = w.time;
    for (const p of w.planes) if (!p.routed && this.due(p)) this.send(p);
    this.remind();
    if (this.help === 'landings') for (const end of new Set<RunwayEnd>(w.planes.filter((p) => p.phase === 'pattern' || p.phase === 'final').map((p) => p.rwy))) this.landings.bringIn(end);
  }
  /** A departure that has asked, or an arrival that has begun its turn off the runway. */
  private due(p: Plane): boolean { return p.phase === 'ready' ? p.delay < 0 : p.phase === 'taxiIn' || turnedOff(p); }
  private send(p: Plane): void {
    const w = this.world, all = w.taxiChoices(p), open = all.filter((c) => !w.routeBlocked(p, c.route)); if (!open.length) return;
    const best = p.arrival ? null : w.suggested(p, open), cost = (c: Choice) => c.route.length / 9 + this.wait(p, c) + (best && c.target !== best ? 60 : 0);
    route(w, p, open.reduce((a, b) => (cost(b) < cost(a) ? b : a)));
  }
  /** How long this way will probably have to wait, at runways it crosses and at the one it leads to. */
  private wait(p: Plane, c: Choice): number {
    const others = this.world.planes.filter((q) => q !== p && q.drive && q.routed);
    const at = (node: string) => others.filter((q) => q.phase !== 'crossing' && crossingAhead(q)?.id === node).length;
    const over = c.route.nodes.filter((n, i) => n.startsWith('H:') && c.route.nodes[i + 1]?.startsWith('H:'));
    return over.reduce((s, n) => s + PER_CROSSING + PER_PLANE * at(n), 0) + (p.arrival ? 0 : 8 * others.filter((q) => !q.arrival && q.drive!.nodes.at(-1)?.id === c.target).length);
  }
  /** Says so when several have stopped at a runway and wait for the player. */
  private remind(): void {
    const w = this.world; if (w.time - this.told < REMIND) return;
    const at = new Map<string, number>();
    for (const p of w.planes) { const next = p.drive && p.routed && p.v < 0.3 && crossingAhead(p); if (next) { const line = CONNECTORS[next.id.slice(2)]!.line; at.set(line, (at.get(line) ?? 0) + 1); } }
    for (const [line, n] of at) if (n >= MANY) { this.told = w.time; w.advise(`${n > MOST ? 'many' : n} waiting to cross ${w.inUse(lineNamed(line))}`); return; }
  }
}
