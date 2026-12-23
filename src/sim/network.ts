// The airport as a graph: taxiways, runway connectors, stands, and the small exclusive zones
// ("blocks") that keep ground traffic apart.
import raw from '../../data/ksan/network.json' with { type: 'json' };
import { type P2, dist, pointToSegment, wrap } from './geom.ts';

export type RunwayEnd = '27' | '09';
export interface Edge { index: number; a: string; b: string; via: string; span: number; points: P2[]; length: number }
export interface Connector {
  id: string; hold: P2; links: string[];
  entries: Partial<Record<RunwayEnd, P2[]>>;
  exits: Partial<Record<RunwayEnd, { path: P2[]; speed: number }>>;
  cross: string | null;
  side: 1 | -1; // 1 south, -1 north
}
export interface Stand { id: string; stop: P2; heading: number; span: number; area: 'T1' | 'T2' | 'cargo' | 'ga'; node: string }

interface Raw {
  runway: { length: number; width: number; thresholds: Record<RunwayEnd, number>; glide: Record<RunwayEnd, number>; bearing: number };
  nodes: Record<string, P2>;
  edges: { a: string; b: string; via: string; span: number; bends: P2[] }[];
  connectors: Record<string, Omit<Connector, 'id' | 'side'>>;
  stands: Record<string, Omit<Stand, 'id'>>;
}
const data = raw as unknown as Raw;

export const RUNWAY = data.runway;
export const NODES: Readonly<Record<string, P2>> = {
  ...data.nodes,
  ...Object.fromEntries(Object.entries(data.connectors).map(([id, c]) => [`H:${id}`, c.hold])),
};
export const CONNECTORS: Readonly<Record<string, Connector>> = Object.fromEntries(
  Object.entries(data.connectors).map(([id, c]) => [id, { ...c, id, side: c.hold[1] > 0 ? 1 : -1 }]));
export const STANDS: Readonly<Record<string, Stand>> = Object.fromEntries(
  Object.entries(data.stands).map(([id, s]) => [id, { ...s, id }]));

const measure = (points: readonly P2[]) => points.slice(1).reduce((s, p, i) => s + dist(points[i]!, p), 0);
const make = (list: Omit<Edge, 'index' | 'length'>[]): Edge[] =>
  list.map((e, index) => ({ ...e, index, length: measure(e.points) }));

export const EDGES: readonly Edge[] = make([
  ...data.edges.map((e) => ({ a: e.a, b: e.b, via: e.via, span: e.span, points: [data.nodes[e.a]!, ...e.bends, data.nodes[e.b]!] })),
  ...Object.values(CONNECTORS).flatMap((c) => c.links.map((l) =>
    ({ a: `H:${c.id}`, b: l, via: c.id, span: 80, points: [c.hold, data.nodes[l]!] }))),
  // crossings from hold line to hold line; each pair once
  ...Object.values(CONNECTORS).filter((c) => c.cross && c.side === 1).map((c) =>
    ({ a: `H:${c.id}`, b: `H:${c.cross}`, via: `cross ${c.id}`, span: 80, points: [c.hold, CONNECTORS[c.cross!]!.hold] })),
]);
export const isCrossing = (e: Edge): boolean => e.via.startsWith('cross');

const around = new Map<string, Edge[]>();
for (const e of EDGES) for (const n of [e.a, e.b]) around.set(n, [...(around.get(n) ?? []), e]);
export const edgesAt = (node: string): readonly Edge[] => around.get(node) ?? [];
export const other = (e: Edge, node: string): string => (e.a === node ? e.b : e.a);
/** The edge's points, starting from the given end. */
export const pointsFrom = (e: Edge, node: string): readonly P2[] => (e.a === node ? e.points : [...e.points].reverse());
const headingOf = (a: P2, b: P2) => Math.atan2(b[1] - a[1], b[0] - a[0]);
export const leaving = (e: Edge, node: string): number => { const p = pointsFrom(e, node); return headingOf(p[0]!, p[1]!); };
/** The direction of travel on arriving at `node` along the edge. */
export const reaching = (e: Edge, node: string): number => { const p = pointsFrom(e, other(e, node)); return headingOf(p[p.length - 2]!, p[p.length - 1]!); };

// ---- blocks: a zone round every node, and pieces of the taxiway between them
const NODE_REACH = 26;
const PIECE = 58;
const LEAST = 18;
export interface Block { id: string; from: number; to: number } // distances along the edge from its `a` end

export const BLOCKS: readonly (readonly Block[])[] = EDGES.map((e) => {
  const L = e.length;
  if (isCrossing(e)) return [{ id: `n:${e.a}`, from: 0, to: 6 }, { id: `x:${e.index}`, from: 6, to: L - 6 }, { id: `n:${e.b}`, from: L - 6, to: L }];
  let reach = Math.min(NODE_REACH, L / 2);
  if (L - 2 * reach < LEAST) reach = L / 2;
  const blocks: Block[] = [{ id: `n:${e.a}`, from: 0, to: reach }];
  const rest = L - 2 * reach, n = rest > 0 ? Math.max(1, Math.round(rest / PIECE)) : 0;
  for (let i = 0; i < n; i++) blocks.push({ id: `e:${e.index}:${i}`, from: reach + (rest * i) / n, to: reach + (rest * (i + 1)) / n });
  blocks.push({ id: `n:${e.b}`, from: L - reach, to: L });
  return blocks;
});

function pieceOf(points: readonly P2[], from: number, to: number): P2[] {
  const out: P2[] = [];
  let at = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / 6));
    for (let k = 0; k <= n; k++) {
      const d = at + (L * k) / n;
      if (d >= from - 0.01 && d <= to + 0.01) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    at += L;
  }
  return out;
}

/** In line, but a wide jet turning off the first to its gate sweeps its wing over the second. */
const WING = [['n:n48', 'n:n49']];
/** Blocks of different taxiways that are too close for two planes at once. */
export const CONFLICTS: ReadonlyMap<string, readonly string[]> = (() => {
  const CLEARANCE = 33;
  const shapes = new Map<string, { points: P2[]; edges: Set<number>; nodes: Set<string> }>();
  EDGES.forEach((e, i) => {
    if (isCrossing(e)) return;
    BLOCKS[i]!.forEach((b) => {
      const s = shapes.get(b.id) ?? { points: [], edges: new Set<number>(), nodes: new Set<string>() };
      s.points.push(...pieceOf(e.points, b.from, b.to)); s.edges.add(i);
      s.nodes.add(e.a).add(e.b);
      shapes.set(b.id, s);
    });
  });
  const list = [...shapes], found = new Map<string, string[]>();
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [ia, a] = list[i]!, [ib, b] = list[j]!;
    const corner = WING.some((w) => w.includes(ia) && w.includes(ib));
    if (!corner && [...a.edges].some((e) => b.edges.has(e))) continue; // follow each other on one taxiway
    if (!corner && ia.startsWith('n:') && ib.startsWith('n:') && !apartNodes(ia.slice(2), ib.slice(2))) continue;
    // near neighbours round a corner are handled by the shared node block
    if (!a.points.some((p) => b.points.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < CLEARANCE))) continue;
    if (!corner && inLine(a.edges, b.edges)) continue;
    found.set(ia, [...(found.get(ia) ?? []), ib]);
    found.set(ib, [...(found.get(ib) ?? []), ia]);
  }
  return found;

  /** Two nodes joined by a chain of short edges in a straight line are places in one queue, not a conflict. */
  function apartNodes(a: string, b: string): boolean { return !edgesAt(a).some((e) => edgesAt(b).some((f) => straight(e, f))); }
  function inLine(a: Set<number>, b: Set<number>): boolean {
    return [...a].some((i) => [...b].some((j) => straight(EDGES[i]!, EDGES[j]!)));
  }
  function straight(e: Edge, f: Edge): boolean {
    for (const n of [e.a, e.b]) if (n === f.a || n === f.b) {
      if (Math.abs(wrap(reaching(e, n) - leaving(f, n))) < 0.6) return true;
    }
    return false;
  }
})();

export const nearestOnRunway = (p: P2): number => pointToSegment(p, [0, 0], [RUNWAY.length, 0]);
/** Which way traffic moves on the runway: -1 toward smaller x (27), 1 toward larger (09). */
export const direction = (end: RunwayEnd): 1 | -1 => (end === '27' ? -1 : 1);
