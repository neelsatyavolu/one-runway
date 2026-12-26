// The airport as a graph: taxiways, runway connectors, stands, and the small exclusive zones
// ("blocks") that keep ground traffic apart.
import { network } from './airport.ts';
import { type P2, dist, wrap } from './geom.ts';

/** One end of a runway, as painted on it: '27', '28L'. */
export type RunwayEnd = string;
/** A runway from its low end to its high one. `u` points along it; `v`, across it, is u turned a quarter from x towards z. */
export interface Line { id: string; low: RunwayEnd; high: RunwayEnd; origin: P2; u: P2; length: number; width: number; thresholds: Readonly<Record<RunwayEnd, number>>; glide: Readonly<Record<RunwayEnd, number>> }
/** Where departures join: the connector and the end they leave from. `from`: only for stands on that side of the first runway. */
export interface Spot { at: string; end: RunwayEnd; from?: 1 | -1; crossing?: boolean; /** Offered to wide jets only. */ big?: boolean; /** Only when the controller asks for it. */ spare?: boolean }
/** Which way the airport works: who lands where, who leaves from where, and what it turns into when the wind does. */
export interface Flow { arrive: readonly RunwayEnd[]; depart: readonly RunwayEnd[]; spots: readonly Spot[]; turnsTo?: string; leave?: Readonly<Record<RunwayEnd, readonly number[]>> }
export interface Edge { index: number; a: string; b: string; via: string; span: number; points: P2[]; length: number; /** A crew is only sent along here when the controller says so. */ spare?: boolean }
export interface Connector {
  id: string; hold: P2; links: string[];
  entries: Partial<Record<RunwayEnd, P2[]>>;
  exits: Partial<Record<RunwayEnd, { path: P2[]; speed: number }>>;
  cross: string | null;
  /** Where the way over the runway bends, from this hold line on; and the way to each link. */
  over?: P2[]; way?: Readonly<Record<string, P2[]>>;
  /** Away from the runway along the taxiway, where that is not straight across. */
  out?: P2;
  /** Of its links and its crossing, those that are spare. */
  spare?: readonly string[];
  side: 1 | -1; // of its runway: 1 where v points
  line: string;
}
export interface Stand { id: string; stop: P2; heading: number; span: number; area: string; node: string }

interface Raw {
  runways: Line[];
  flows: Record<string, Flow>;
  bearing: number;
  tastes: Readonly<Record<string, number>>[];
  /** In line, but a wide jet turning off the first to its gate sweeps its wing over the second. */
  wings?: [string, string][];
  nodes: Record<string, P2>;
  edges: { a: string; b: string; via: string; span: number; bends: P2[]; spare?: boolean }[];
  connectors: Record<string, Omit<Connector, 'id' | 'side' | 'line'> & { line?: string }>;
  stands: Record<string, Omit<Stand, 'id'>>;
  /** Gates out of use: too tight to push back from. */
  closed?: { id: string; stop: P2; heading: number }[];
}
const data = network as Raw;

export const LINES: readonly Line[] = data.runways;
export const FLOWS = data.flows;
export const TASTES = data.tastes;
/** A taxiway leads round the end of the departure runway: slower than crossing it, but nobody has to wait for a gap. */
export const AROUND: boolean = (network as { around?: boolean }).around ?? false;
export const CLOSED = data.closed ?? [];
/** Degrees from north of the x axis. */
export const BEARING = data.bearing;
/** The first runway, along the x axis. */
export const RUNWAY = LINES[0]!;
const byEnd = new Map(LINES.flatMap((l) => [[l.low, l], [l.high, l]] as const));
export const lineOf = (end: RunwayEnd): Line => byEnd.get(end)!;
export const lineNamed = (id: string): Line => LINES.find((l) => l.id === id)!;
/** Metres along the runway from its low end, and across it. */
export const onLine = (l: Line, x: number, z: number): P2 => { const a = x - l.origin[0], b = z - l.origin[1]; return [a * l.u[0] + b * l.u[1], b * l.u[0] - a * l.u[1]]; };
export const offLine = (l: Line, s: number, t: number): P2 => [l.origin[0] + s * l.u[0] - t * l.u[1], l.origin[1] + s * l.u[1] + t * l.u[0]];
/** Which way traffic moves on the runway: -1 toward its low end (27), 1 toward its high one (09). */
export const direction = (end: RunwayEnd): 1 | -1 => (end === lineOf(end).high ? -1 : 1);
/** A taxiway as people call it: the map keeps E north and south of the runway apart as E.n and E.s. */
export const called = (way: string): string => way.replace(/\b([A-Z]\d?)\.[a-z]\b/g, '$1');
/** The way a route goes, as it is read out: a taxiway made of several pieces is named once. */
export const readOut = (via: readonly string[]): string => via.map(called).filter((v, i, all) => v !== all[i - 1]).join(', ');
/** The heading flown on it. */
export const heading = (end: RunwayEnd): number => { const u = lineOf(end).u; return direction(end) === 1 ? Math.atan2(u[1], u[0]) : Math.atan2(-u[1] + 0, -u[0]); };
/** Where other runways cross this one: metres along each. */
const meet = new Map(LINES.map((l) => [l.id, LINES.flatMap((m) => { const det = l.u[0] * m.u[1] - l.u[1] * m.u[0]; if (Math.abs(det) < 0.2) return []; const dx = m.origin[0] - l.origin[0], dz = m.origin[1] - l.origin[1], s = (dx * m.u[1] - dz * m.u[0]) / det, o = (dx * l.u[1] - dz * l.u[0]) / det; return s > 0 && s < l.length && o > 0 && o < m.length ? [{ line: m, s, other: o }] : []; })]));
export const crossings = (l: Line): readonly { line: Line; s: number; other: number }[] => meet.get(l.id)!;
/** Side by side and so close that the wake of one drifts to the other. */
/** The runway ends on the sign at a hold line, as the pilot faces them: the one whose start is to the left comes first. Only one where a runway begins. */
export function facing(l: Line, hold: readonly [number, number]): RunwayEnd[] {
  const [s, off] = onLine(l, ...hold); if (s < AT_START) return [l.low]; if (s > l.length - AT_START) return [l.high];
  return off > 0 ? [l.low, l.high] : [l.high, l.low];
}
const AT_START = 45; // metres
export const beside = (l: Line, m: Line): boolean => l !== m && Math.abs(l.u[0] * m.u[1] - l.u[1] * m.u[0]) < 0.05 && Math.abs(onLine(l, ...m.origin)[1]) < 760;
export const NODES: Readonly<Record<string, P2>> = {
  ...data.nodes,
  ...Object.fromEntries(Object.entries(data.connectors).map(([id, c]) => [`H:${id}`, c.hold])),
};
export const CONNECTORS: Readonly<Record<string, Connector>> = Object.fromEntries(
  Object.entries(data.connectors).map(([id, c]) => { const line = c.line ?? RUNWAY.id; return [id, { ...c, id, line, side: onLine(lineNamed(line), ...c.hold)[1] > 0 ? 1 : -1 }]; }));
export const STANDS: Readonly<Record<string, Stand>> = Object.fromEntries(
  Object.entries(data.stands).map(([id, s]) => [id, { ...s, id }]));

/** A gate with a bridge and a crew, not a place on the business or freight ramps. */
export const airline = (s: Stand): boolean => s.area !== 'ga' && s.area !== 'cargo';

const measure = (points: readonly P2[]) => points.slice(1).reduce((s, p, i) => s + dist(points[i]!, p), 0);
const make = (list: Omit<Edge, 'index' | 'length'>[]): Edge[] =>
  list.map((e, index) => ({ ...e, index, length: measure(e.points) }));

export const EDGES: readonly Edge[] = make([
  ...data.edges.map((e) => ({ a: e.a, b: e.b, via: e.via, span: e.span, spare: e.spare, points: [data.nodes[e.a]!, ...e.bends, data.nodes[e.b]!] })),
  ...Object.values(CONNECTORS).flatMap((c) => c.links.map((l) =>
    ({ a: `H:${c.id}`, b: l, via: c.id, span: 80, spare: c.spare?.includes(l), points: [c.hold, ...(c.way?.[l] ?? []), data.nodes[l]!] }))),
  // crossings from hold line to hold line; each pair once
  ...Object.values(CONNECTORS).filter((c) => c.cross && c.side === 1).map((c) =>
    ({ a: `H:${c.id}`, b: `H:${c.cross}`, via: `cross ${c.id}`, span: 80, spare: c.spare?.includes(c.cross!), points: [c.hold, ...(c.over ?? [...(CONNECTORS[c.cross!]!.over ?? [])].reverse()), CONNECTORS[c.cross!]!.hold] })),
]);
/** Unit vector from the runway out along a connector's taxiway: its hold line is painted square to this. */
export const outward = (c: Connector): P2 => { if (c.out) return c.out; const { u } = lineNamed(c.line); return [-u[1] * c.side + 0, u[0] * c.side]; };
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

const WING = data.wings ?? [];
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
  const boxes = list.map(([, s]) => { const x = s.points.map((p) => p[0]), z = s.points.map((p) => p[1]); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] as const; });
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const m = boxes[i]!, n = boxes[j]!; if (m[0] - n[2] >= CLEARANCE || n[0] - m[2] >= CLEARANCE || m[1] - n[3] >= CLEARANCE || n[1] - m[3] >= CLEARANCE) continue; // nowhere near each other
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
