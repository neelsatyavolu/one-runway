// What the controller can choose from when sending a plane on its way: where to, and by which taxiways.
import { turnedOff } from './exits.ts';
import { CONNECTORS, STANDS, readOut } from './network.ts';
import type { Plane } from './plane.ts';
import { type Choice, holdNode } from './routes.ts';
import { type From, everyWay, wayOf, wayThrough } from './ways.ts';
import type { World } from './world.ts';

/** A place a plane can be sent to: a hold line at its runway, or its gate. */
export interface Goal { to: string; label: string; /** Where it joins the runway. */ at: string | null }
export interface Offer extends Goal { ways: Choice[] }
const DOWN: ReadonlySet<string> = new Set(['pattern', 'final', 'flare', 'rollout']);

/** From where on it can still be sent another way. */
function startOf(w: World, p: Plane): From | null {
  if (p.arrival && p.phase !== 'taxiIn' && !turnedOff(p)) return p.exit && DOWN.has(p.phase) ? { from: holdNode(p.exit), heading: w.exitHeading(CONNECTORS[p.exit]!, p.rwy), span: p.type.span } : null;
  if (!p.arrival && p.phase !== 'ready' && p.phase !== 'taxiOut') return null;
  const at = w.decision(p); return at && { from: at.node, heading: at.heading, span: p.type.span };
}
export function goals(w: World, p: Plane): Goal[] {
  const s = STANDS[p.stand]!; if (p.arrival) return [{ to: s.node, label: `Gate ${p.stand}`, at: null }];
  const side = s.stop[1] < 0 ? -1 : 1, far = w.mustUse(p) !== null;
  return w.flow.spots.filter((q) => (!q.from || q.from === side) && far === !!q.big && (q.big || w.longEnough(p, q.at))).map((q) => ({ to: holdNode(q.at), label: q.at, at: q.at }));
}
/** The most ways listed for one place, and how much longer than the best they may be. The others are there for whoever points at them. */
const LISTED = 5, LONGER = 1.35, MORE = 220;
const cost = (c: Choice): number => c.route.length + (c.route.crosses ? 400 : 0);
const words = (c: Choice): string => readOut(c.route.via);
/** For each place it can go, the few ways that differ in what a controller would say, the best first. */
export function offers(w: World, p: Plane): Offer[] {
  const from = startOf(w, p); if (!from) return [];
  return goals(w, p).flatMap((g) => {
    const all = everyWay(from, g.to, g.label); if (!all.length) return [];
    const ways = all.filter((c, i) => cost(c) <= cost(all[0]!) * LONGER + MORE && all.findIndex((o) => words(o) === words(c)) === i).sort((a, b) => cost(a) - cost(b));
    return [{ ...g, ways: ways.slice(0, LISTED) }];
  });
}
/** The best way to one of its places by these taxiways, in whichever order serves; the last may take the place of the others. */
export function through(w: World, p: Plane, g: Goal, edges: readonly number[], add: number): { choice: Choice; edges: number[] } | null {
  const from = startOf(w, p); if (!from) return null;
  const tries = [...edges.map((_, i) => [...edges.slice(0, i), add, ...edges.slice(i)]), [...edges, add]].flatMap((l) => { const c = wayThrough(from, g.to, g.label, l); return c ? [{ choice: c, edges: l }] : []; }).sort((a, b) => cost(a.choice) - cost(b.choice));
  if (tries.length || !edges.length) return tries[0] ?? null;
  const alone = wayThrough(from, g.to, g.label, [add]); return alone && { choice: alone, edges: [add] };
}
/** The same way again, from where the plane is by now. */
export function again(w: World, p: Plane, g: Goal, edges: readonly number[]): Choice | null { const from = startOf(w, p); return from && wayThrough(from, g.to, g.label, edges); }
/** The way with this id, if it is still open. */
export function named(w: World, p: Plane, id: string): Choice | null {
  const from = startOf(w, p), g = goals(w, p).find((q) => id.startsWith(`${q.to}|`)); return from && g ? wayOf(from, id, g.label) : null;
}
