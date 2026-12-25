// Which planes can stand side by side: some gates lie so close together that one plane cannot leave past another, or be passed
// on the taxi lane behind it. Airports keep lists of such pairs; these are worked out from the gates, the first time each is asked for.
import { type AircraftType, TYPES } from './aircraft.ts';
import { touching } from './contact.ts';
import { dist } from './geom.ts';
import { EDGES, STANDS } from './network.ts';
import type { Plane } from './plane.ts';
import { brushes, lanes, pushPlans, sweep } from './pushback.ts';
import type { World } from './world.ts';

/** Gates further apart than this have nothing to do with each other, m. */
const NEAR = 170;
/** The widest plane that comes past on a lane made for wide ones. */
const WIDE = TYPES.b789!;

/** A plane of this type as it stands at a gate. */
const standing = (type: AircraftType, stand: string, rwy = ''): Plane => {
  const s = STANDS[stand]!; return { type, mass: type.takeoffMass, stand, rwy, phase: 'gate', city: '', arrival: false, alt: 0, x: s.stop[0], z: s.stop[1], h: s.heading } as Plane;
};
const kept = <T>(known: Map<string, T>, key: string, work: () => T): T => { const old = known.get(key); if (old !== undefined) return old; const made = work(); known.set(key, made); return made; };

const long = new Map<string, boolean>();
/** Would its tail reach into a lane that wide planes use? */
export function sticksOut(type: AircraftType, stand: string): boolean {
  return kept(long, `${stand}:${type.id}`, () => {
    const p = standing(type, stand);
    return EDGES.some((e) => e.span >= WIDE.span && ![e.a, e.b].some((n) => n.startsWith('H:') || n.startsWith('x')) && e.points.some((b, i) => {
      const a = e.points[i - 1]; if (!a) return false;
      const L = dist(a, b), h = Math.atan2(b[1] - a[1], b[0] - a[0]); if (dist(a, [p.x, p.z]) > L + 130) return false;
      for (let u = 0; u <= L; u += 4) { const x = a[0] + ((b[0] - a[0]) * u) / L, z = a[1] + ((b[1] - a[1]) * u) / L; if (touching({ ...p, type: WIDE, x, z, h }, p) || touching({ ...p, type: WIDE, x, z, h: h + Math.PI }, p)) return true; }
      return false;
    }));
  });
}

const ways = new Map<string, { edge: number; poses: ReturnType<typeof sweep> }[]>(), open = new Map<string, Set<number>>(), pairs = new Map<string, boolean>();
/** Is there no way for one of the two to leave while the other stands there? */
export function clash(world: World, a: AircraftType, at: string, b: AircraftType, by: string): boolean {
  if (dist(STANDS[at]!.stop, STANDS[by]!.stop) > NEAR) return false;
  const one = `${at}:${a.id}`, two = `${by}:${b.id}`, flow = world.flowName;
  return kept(pairs, [flow, ...[one, two].sort()].join(' '), () => {
    const p = standing(a, at, world.flow.depart[0]), q = standing(b, by, world.flow.depart[0]);
    const shut = (m: Plane, key: string, still: Plane): boolean => {
      const all = kept(ways, key, () => lanes(m, world.standLead(m).points).map((lane) => ({ edge: lane.edge.index, poses: sweep(m, lane) }))), free = all.filter((l) => !brushes(m, l.poses, still));
      if (free.length === all.length) return false; if (!free.length) return true;
      // only some ways are free: do those lead to a runway? The search takes longer, so it comes last
      const out = kept(open, `${flow} ${key}`, () => new Set(pushPlans(world, m).map((plan) => plan.edge.index))); return !free.some((l) => out.has(l.edge));
    };
    return touching(p, q) || shut(p, one, q) || shut(q, two, p);
  });
}

/** Can this type use the gate, with those who stand at the others or are on their way to them? */
export const fitsBeside = (world: World, type: AircraftType, stand: string): boolean => !sticksOut(type, stand)
  && !world.planes.some((q) => q.stand !== stand && (q.arrival || q.phase === 'gate') && !!STANDS[q.stand] && clash(world, type, stand, q.type, q.stand));
