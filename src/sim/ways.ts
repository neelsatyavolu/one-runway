// Every way across the airport that makes sense: the shortest, and for each taxiway it leaves out, the best way that takes it.
// The crews know only the few usual ones (routes.ts); all of these are the controller's to choose from.
import { type Edge, CONNECTORS, EDGES, LINES, NODES, edgesAt, isCrossing, leaving, onLine, reaching } from './network.ts';
import { wrap } from './geom.ts';
import { type Choice, MAX_TURN, OVER, type Route, TURN_COST, describe } from './routes.ts';

export interface From { from: string; /** Where the nose points when setting off. */ heading: number; span: number }
/** An edge taken from one of its ends: two for each. */
interface Step { edge: Edge; from: string; to: string }
const STEPS: readonly Step[] = EDGES.flatMap((edge) => [{ edge, from: edge.a, to: edge.b }, { edge, from: edge.b, to: edge.a }]);
const stepOf = (e: Edge, from: string): number => e.index * 2 + (e.a === from ? 0 : 1);
const turned = (h: number, next: Step): number => Math.abs(wrap(leaving(next.edge, next.from) - h));
/** What may follow each step, and what the turn into it costs. A hold line leads over the runway or, from it, off: never past it. */
const NEXT: readonly (readonly { step: number; turn: number }[])[] = STEPS.map((s) => edgesAt(s.to).flatMap((e) => {
  if (e === s.edge || (s.to.startsWith('H:') && isCrossing(e) === isCrossing(s.edge))) return [];
  const step = stepOf(e, s.to), turn = turned(reaching(s.edge, s.to), STEPS[step]!); return turn > MAX_TURN ? [] : [{ step, turn: turn * TURN_COST }];
}));
const BEFORE: readonly (readonly { step: number; turn: number }[])[] = (() => { const back: { step: number; turn: number }[][] = STEPS.map(() => []); NEXT.forEach((l, i) => { for (const n of l) back[n.step]!.push({ step: i, turn: n.turn }); }); return back; })();

/** What each step costs this plane on its way from one place to another; Infinity where it may not go. */
function costs({ from, span }: From, to: string): Float64Array {
  const side = (l: (typeof LINES)[number], n: string) => Math.sign(onLine(l, ...NODES[n]!)[1]), between = new Set(LINES.filter((l) => side(l, from) !== side(l, to)).map((l) => l.id));
  return Float64Array.from(STEPS, (s) => (s.edge.span < span || (isCrossing(s.edge) && !between.has(CONNECTORS[s.from.slice(2)]!.line)) ? Infinity : s.edge.length + (isCrossing(s.edge) ? OVER : 0)));
}
/** The cheapest way to have taken each step, beginning with any of `open`; and what came before it. */
function spread(open: readonly { step: number; cost: number }[], price: Float64Array, links: typeof NEXT): { cost: Float64Array; back: Int32Array } {
  const cost = new Float64Array(STEPS.length).fill(Infinity), back = new Int32Array(STEPS.length).fill(-1), queue = new Set<number>();
  for (const o of open) if (o.cost < cost[o.step]!) { cost[o.step] = o.cost; queue.add(o.step); }
  while (queue.size) {
    let at = -1; for (const q of queue) if (at < 0 || cost[q]! < cost[at]!) at = q;
    queue.delete(at);
    for (const n of links[at]!) { const c = cost[at]! + n.turn + price[n.step]!; if (c < cost[n.step]!) { cost[n.step] = c; back[n.step] = at; queue.add(n.step); } }
  }
  return { cost, back };
}
const setOff = (f: From, price: Float64Array) => edgesAt(f.from).flatMap((e) => { const step = stepOf(e, f.from), turn = turned(f.heading, STEPS[step]!); return turn > MAX_TURN ? [] : [{ step, cost: turn * TURN_COST + price[step]! }]; });
const chain = (at: number, back: Int32Array): number[] => { const out: number[] = []; for (let s = at; s >= 0; s = back[s]!) out.push(s); return out; };
/** The route, unless it comes back to where it has been. */
const made = (steps: readonly number[]): Route | null => { const r = describe(steps.map((s) => ({ edge: STEPS[s]!.edge.index, from: STEPS[s]!.from }))); return new Set(r.nodes).size === r.nodes.length ? r : null; };
const choice = (route: Route, label: string, to: string): Choice => ({ id: `${to}|${route.legs.map((l) => l.edge).join()}`, label, route, target: to });

/** Longer than this, times the shortest and some metres more, is no way anybody would send a plane. */
const LONGEST = 1.7, SPARE = 500;
/** Metres of taxiway no better way takes that make one worth offering. */
const FRESH = 40;
/** Every sensible way there, the easiest first: between them they take every taxiway a sensible way can. */
export function everyWay(start: From, to: string, label: string): Choice[] {
  if (start.from === to) return [choice(describe([], to), label, to)];
  const price = costs(start, to), out = spread(setOff(start, price), price, NEXT);
  const home = spread(STEPS.flatMap((s, step) => (s.to === to ? [{ step, cost: price[step]! }] : [])), price, BEFORE);
  const found = STEPS.map((_, i) => ({ i, cost: out.cost[i]! + home.cost[i]! - price[i]! })).filter((c) => Number.isFinite(c.cost)).sort((a, b) => a.cost - b.cost); if (!found.length) return [];
  const had = new Set<number>(), kept: Route[] = [], best = found[0]!.cost;
  for (const { i, cost } of found) {
    if (cost > best * LONGEST + SPARE) break;
    if (had.has(STEPS[i]!.edge.index)) continue;
    const r = made([...chain(i, out.back).reverse(), ...chain(i, home.back).slice(1)]); if (!r) continue;
    const fresh = r.legs.filter((l) => !had.has(l.edge)).reduce((n, l) => n + EDGES[l.edge]!.length, 0); if (kept.length && fresh < FRESH) continue;
    kept.push(r); for (const l of r.legs) had.add(l.edge);
  }
  return kept.map((r) => choice(r, label, to));
}
/** The best way there that takes these taxiways, one after another; null when there is none. */
export function wayThrough(start: From, to: string, label: string, through: readonly number[]): Choice | null {
  const price = costs(start, to); let open = setOff(start, price); const parts: Int32Array[] = [];
  for (const edge of through) { const s = spread(open, price, NEXT); parts.push(s.back); open = [edge * 2, edge * 2 + 1].flatMap((step) => (Number.isFinite(s.cost[step]!) ? [{ step, cost: s.cost[step]! }] : [])); }
  const last = spread(open, price, NEXT); let at = -1; STEPS.forEach((s, i) => { if (s.to === to && Number.isFinite(last.cost[i]!) && (at < 0 || last.cost[i]! < last.cost[at]!)) at = i; }); if (at < 0) return null;
  let steps = chain(at, last.back); for (const back of parts.reverse()) steps = [...steps, ...chain(steps.at(-1)!, back).slice(1)];
  const r = made(steps.reverse()); return r && choice(r, label, to);
}
/** The way a choice's id stands for, if this plane can take it from where it is. */
export function wayOf(start: From, id: string, label: string): Choice | null {
  const [to = '', list = ''] = id.split('|'); if (!NODES[to]) return null;
  if (!list) return start.from === to ? choice(describe([], to), label, to) : null;
  const price = costs(start, to), steps: number[] = []; let node = start.from;
  for (const k of list.split(',')) {
    const e = EDGES[Number(k)]; if (!e || (e.a !== node && e.b !== node)) return null;
    const step = stepOf(e, node), last = steps.at(-1); if (!Number.isFinite(price[step]!) || !(last === undefined ? setOff(start, price) : NEXT[last]!).some((n) => n.step === step)) return null;
    steps.push(step); node = STEPS[step]!.to;
  }
  const r = node === to ? made(steps) : null; return r && choice(r, label, to);
}
