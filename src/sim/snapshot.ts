// The whole world as plain data and back again, for carrying a shift on another day. Things that belong to the
// airport rather than the shift (runways, aircraft types, flights) are kept by name, and found again in the page.
import { TYPES } from './aircraft.ts';
import { CODE } from './airport.ts';
import { Blocks } from './blocks.ts';
import { Path } from './geom.ts';
import { Lookout } from './lookout.ts';
import { Meetings } from './meeting.ts';
import { CONNECTORS, EDGES, FLOWS, LINES, NODES, STANDS } from './network.ts';
import { Random } from './random.ts';
import { Requests } from './requests.ts';
import type { Scenario } from './scenario.ts';
import { EXTRAS, FLIGHTS, Queue, Traffic } from './traffic.ts';
import { World } from './world.ts';

/** Counts up whenever a saved world no longer means the same to the code. */
const VERSION = 2;
const CLASSES: Readonly<Record<string, { prototype: object }>> = { Blocks, Lookout, Meetings, Path, Queue, Random, Requests, Traffic, World };
const FIXED: ReadonlyMap<object, string> = new Map<object, string>([
  ...Object.entries(TYPES).map(([k, v]) => [v, `type:${k}`] as const), ...LINES.map((l) => [l, `line:${l.id}`] as const),
  ...Object.entries(FLOWS).map(([k, v]) => [v as object, `flow:${k}`] as const), ...Object.entries(CONNECTORS).map(([k, v]) => [v, `way:${k}`] as const), ...FLIGHTS.map((f, i) => [f, `flight:${i}`] as const), ...EXTRAS.map((f) => [f, `extra:${f.id}`] as const),
]);
const NAMED: ReadonlyMap<string, object> = new Map([...FIXED].map(([o, k]) => [k, o]));

/** Something else than a plain value stands as the number of its node. */
interface Ref { r: number }
type Value = Ref | string | number | boolean | null | undefined;
type Node = { k: 'fixed'; id: string } | { k: 'raw'; v: number[] | Float32Array } | { k: 'list' | 'set'; v: Value[] } | { k: 'map'; v: [Value, Value][] } | { k: 'object'; of: string | null; v: Record<string, Value> };
export interface Snapshot { version: number; airport: string; map: string; nodes: Node[] }

/** Tells one drawing of the airport and its timetable from another: planes on ways that have moved cannot go on. */
export const mapMark = (): string => {
  let n = 7; const s = JSON.stringify([NODES, EDGES.map((e) => [e.a, e.b, e.points, e.span]), CONNECTORS, STANDS, FLIGHTS.length, FLIGHTS.map((f) => f.id + f.gate)]);
  for (let i = 0; i < s.length; i++) n = (Math.imul(n, 31) + s.charCodeAt(i)) | 0; return `${VERSION}:${n}`;
};

export function snapshot(world: World): Snapshot {
  const nodes: Node[] = [], seen = new Map<object, number>();
  const put = (v: unknown): Value => {
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error('a saved world holds only data');
    if (v === null || typeof v !== 'object') return v as Value;
    const known = seen.get(v); if (known !== undefined) return { r: known };
    const at = nodes.length; seen.set(v, at); nodes.push({ k: 'list', v: [] }); nodes[at] = node(v); return { r: at };
  };
  const node = (v: object): Node => {
    const id = FIXED.get(v); if (id) return { k: 'fixed', id };
    if (v instanceof Float32Array) return { k: 'raw', v: v.slice() };
    if (Array.isArray(v)) return v.every((x) => typeof x === 'number') ? { k: 'raw', v: [...v] } : { k: 'list', v: v.map(put) };
    if (v instanceof Set) return { k: 'set', v: [...v].map(put) };
    if (v instanceof Map) return { k: 'map', v: [...v].map(([a, b]) => [put(a), put(b)]) };
    const plain = Object.getPrototypeOf(v) === Object.prototype, of = plain ? null : Object.keys(CLASSES).find((k) => CLASSES[k]!.prototype === Object.getPrototypeOf(v)); if (of === undefined) throw new Error(`cannot save a ${v.constructor.name}`);
    return { k: 'object', of, v: Object.fromEntries(Object.entries(v).filter(([, x]) => !(v instanceof World && typeof x === 'function')).map(([k, x]) => [k, put(x)])) };
  };
  put(world); return { version: VERSION, airport: CODE, map: mapMark(), nodes };
}

/** The world it was, or null when the airport has changed since. */
export function restore(s: Snapshot): World | null {
  if (s.version !== VERSION || s.airport !== CODE || s.map !== mapMark()) return null;
  const scenario = (id: Value): Scenario => { const n = s.nodes[(id as Ref).r] as { v: Record<string, Value> }; return Object.fromEntries(Object.entries(n.v).map(([k, v]) => [k, get(v)])) as unknown as Scenario; };
  const made: (object | undefined)[] = [];
  const get = (v: Value): unknown => (v !== null && typeof v === 'object' ? made[v.r] ?? build(v.r) : v);
  const build = (i: number): object => {
    const n = s.nodes[i]!;
    switch (n.k) {
      case 'fixed': { const o = NAMED.get(n.id) ?? (n.id.startsWith('extra:') ? {} : undefined); /* a made-up flight that is no longer among them */ if (!o) throw new Error(`${n.id} is gone`); return (made[i] = o); }
      case 'raw': return (made[i] = n.v.slice());
      case 'list': { const o: unknown[] = []; made[i] = o; for (const v of n.v) o.push(get(v)); return o; }
      case 'set': { const o = new Set(); made[i] = o; for (const v of n.v) o.add(get(v)); return o; }
      case 'map': { const o = new Map(); made[i] = o; for (const [a, b] of n.v) o.set(get(a), get(b)); return o; }
      case 'object': {
        // the world brings its own functions along, so it is made anew and then filled
        const o: object = n.of === 'World' ? new World({ ...scenario(n.v.scenario), parked: 0 }, 1) : n.of ? Object.create(CLASSES[n.of]!.prototype) as object : {}; made[i] = o;
        for (const [k, v] of Object.entries(n.v)) (o as Record<string, unknown>)[k] = get(v); if (o instanceof Queue) o.complete(); return o;
      }
    }
  };
  const w = get({ r: 0 }) as World; w.resume(); return w;
}
