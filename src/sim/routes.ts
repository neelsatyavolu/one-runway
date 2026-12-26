// Finding ways across the airport, and the small set of named routes the player chooses between.
import { AROUND, BLOCKS, CONNECTORS, EDGES, LINES, NODES, TASTES, edgesAt, isCrossing, leaving, onLine, other, pointsFrom, reaching } from './network.ts';
import { type P2, wrap } from './geom.ts';

export interface Leg { edge: number; from: string }
export interface Route {
  legs: readonly Leg[];
  nodes: readonly string[];
  length: number;
  /** The taxiways in order, as a controller would say them: "B, D, B1". */
  via: readonly string[];
  crosses: boolean;
}

export const MAX_TURN = (128 * Math.PI) / 180;
/** Metres of extra cost for each radian turned: straight on is easier. */
export const TURN_COST = 28;
/** What going over a runway costs beside its length: waiting for it. */
export const OVER = 400;

export interface Search {
  from: string;
  /** Direction the nose points when setting off. */
  heading: number;
  to: string;
  span: number;
  /** Multiplies the length of a taxiway, by letter. */
  prefer?: Readonly<Record<string, number>>;
  crossing?: boolean;
  avoid?: ReadonlySet<string>;
}

/** The cheapest way that never needs a turn a plane cannot make. */
export function findRoute({ from, heading, to, span, prefer = {}, crossing = false, avoid }: Search): Route | null {
  interface Seen { cost: number; leg: Leg; back: string | null; node: string }
  const best = new Map<string, Seen>();
  // nobody crosses a runway that both ends of the way lie on the same side of
  const side = (l: (typeof LINES)[number], node: string) => Math.sign(onLine(l, ...NODES[node]!)[1]), between = new Set(crossing ? LINES.filter((l) => side(l, from) !== side(l, to)).map((l) => l.id) : []);
  const open: { key: string; cost: number }[] = [];
  const offer = (leg: Leg, cost: number, back: string | null) => {
    const key = `${leg.edge}:${leg.from}`;
    const old = best.get(key);
    if (old && old.cost <= cost) return;
    best.set(key, { cost, leg, back, node: other(EDGES[leg.edge]!, leg.from) });
    open.push({ key, cost });
  };
  const expand = (node: string, h: number, cost: number, back: string | null) => {
    for (const e of edgesAt(node)) {
      if (e.spare || e.span < span || (isCrossing(e) && !between.has(CONNECTORS[e.a.slice(2)]!.line)) || avoid?.has(other(e, node))) continue;
      // hold lines are ends of the road, except for the plane going there or across
      const next = other(e, node);
      if (next.startsWith('H:') && next !== to && !crossing) continue;
      const turn = Math.abs(wrap(leaving(e, node) - h));
      if (turn > MAX_TURN) continue;
      offer({ edge: e.index, from: node }, cost + e.length * (prefer[e.via] ?? 1) + turn * TURN_COST + (isCrossing(e) ? OVER : 0), back);
    }
  };
  expand(from, heading, 0, null);
  const done = new Set<string>();
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.cost < open[k]!.cost) k = i;
    const { key } = open.splice(k, 1)[0]!;
    if (done.has(key)) continue;
    done.add(key);
    const at = best.get(key)!;
    if (at.node === to) {
      const legs: Leg[] = [];
      for (let c: Seen | undefined = at; c; c = c.back ? best.get(c.back) : undefined) legs.unshift(c.leg);
      return describe(legs);
    }
    expand(at.node, reaching(EDGES[at.leg.edge]!, at.node), at.cost, key);
  }
  return null;
}

export function describe(legs: readonly Leg[], from = legs[0]!.from): Route {
  const via: string[] = [];
  for (const l of legs) {
    const v = EDGES[l.edge]!.via;
    if (via[via.length - 1] !== v) via.push(v);
  }
  return {
    legs, via, nodes: [from, ...legs.map((l) => other(EDGES[l.edge]!, l.from))],
    length: legs.reduce((s, l) => s + EDGES[l.edge]!.length, 0),
    crosses: legs.some((l) => isCrossing(EDGES[l.edge]!)),
  };
}

/** The route's line on the ground. */
export function routePoints(route: Route): P2[] {
  const out: P2[] = [];
  for (const l of route.legs) {
    const p = pointsFrom(EDGES[l.edge]!, l.from);
    out.push(...(out.length ? p.slice(1) : p));
  }
  return out;
}

export interface BlockSpan { id: string; from: number; to: number }
/** The blocks a route passes through, in order, with distances along `routePoints`. */
export function routeBlocks(route: Route): BlockSpan[] {
  const out: BlockSpan[] = [];
  let at = 0;
  for (const l of route.legs) {
    const e = EDGES[l.edge]!;
    const list = BLOCKS[l.edge]!;
    const along = e.a === l.from ? list.map((b) => ({ id: b.id, from: b.from, to: b.to }))
      : [...list].reverse().map((b) => ({ id: b.id, from: e.length - b.to, to: e.length - b.from }));
    for (const b of along) {
      const last = out[out.length - 1];
      if (last && last.id === b.id) last.to = at + b.to;
      else out.push({ id: b.id, from: at + b.from, to: at + b.to });
    }
    at += e.length;
  }
  return out;
}

export interface Choice { id: string; label: string; route: Route; target: string }

/** Up to `limit` clearly different routes to one place, shortest first. */
export function choices(search: Omit<Search, 'prefer'>, label: string, limit = 3): Choice[] {
  // the next junction is already the one wanted: straight in, not all the way round and back to it
  if (search.from === search.to) return [{ id: search.to, label, route: describe([], search.to), target: search.to }];
  const found = new Map<string, Route>();
  for (const prefer of TASTES) {
    const r = findRoute({ ...search, prefer });
    if (r) found.set(r.nodes.join('>'), r);
  }
  const all = [...found.values()].sort((a, b) => a.length - b.length);
  if (!all.length) return [];
  const kept: Route[] = [];
  for (const r of all) {
    if (r.length > all[0]!.length * 1.6 + 150) continue;
    // a route must differ over a good part of its way to be worth offering
    const fresh = kept.every((k) => {
      const had = new Set(k.legs.map((l) => l.edge));
      return r.legs.filter((l) => !had.has(l.edge)).reduce((s, l) => s + EDGES[l.edge]!.length, 0) > 170;
    });
    if (fresh) kept.push(r);
    if (kept.length === limit) break;
  }
  return kept.map((route) => ({ id: route.nodes.join('>'), label, route, target: search.to }));
}

/** Ways to a gate: over a runway only when there is no other, or when the other is the long way round its end. */
export function waysHome(search: Omit<Search, 'prefer' | 'crossing'>, label: string): Choice[] {
  const dry = choices(search, label); if (dry.length && !AROUND) return dry;
  const over = choices({ ...search, crossing: true }, label, 2); if (!dry.length) return over;
  return [...over.filter((c) => c.route.crosses), ...dry.slice(0, 2)].sort((a, b) => a.route.length - b.route.length);
}

export const holdNode = (connector: string): string => `H:${connector}`;
export const nodeAt = (id: string): P2 => NODES[id]!;
export const connectorOf = (node: string) => (node.startsWith('H:') ? CONNECTORS[node.slice(2)]! : null);
