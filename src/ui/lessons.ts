// What the first shifts teach, at each airport.
import type { Game } from '../game.ts';
import { crossingAhead, farSide, turnedOff } from '../sim/exits.ts';
import { advised, fitNow } from '../sim/forecast.ts';
import { CONNECTORS, RUNWAY, lineNamed, lineOf } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import { STEP } from '../sim/world.ts';

export interface Lesson { id: string; title: string; body: (plane: string) => string; when: (g: Game) => string | null; done: (g: Game, plane: string) => boolean; /** The command to outline on the card, or how to tell which is right just now. */ mark?: string | ((g: Game, plane: string) => string | null | undefined); /** Seconds before it gives up. */ most?: number; /** Lessons that wait while there is a chance for this one: a landing lasts seconds, and a gap comes again. */ over?: readonly string[] }
const find = (g: Game, f: (p: Game['world']['planes'][number]) => boolean) => g.world.planes.find(f)?.id ?? null;
/** Waiting for the player to say something. */
const needy = (p: Game['world']['planes'][number]) => p.phase === 'ready' || p.phase === 'holding' || p.phase === 'final' && !p.cleared;
/** At the runway, whatever the card says is safe: nothing while the plane should wait. */
const safest = (g: Game, id: string) => { const p = g.world.plane(id); return p ? advised(fitNow(g.world, p)) : null; };
const toCross = (p: Game['world']['planes'][number]): boolean => (p.phase === 'taxiIn' || p.phase === 'taxiOut') && !!crossingAhead(p);
const clearOf = (g: Game, id: string) => { const p = g.world.plane(id), over = p && toCross(p) && farSide(p); return over ? lineNamed(CONNECTORS[over.slice(2)]!.line) : null; };
/** Nobody on the runway a plane wants to cross, and nobody about to land on it. */
const mayCross = (g: Game, id: string) => { const line = clearOf(g, id), w = g.world; return line && !w.occupants(undefined, line).length && !w.planes.some((q) => q.phase === 'final' && lineOf(q.rwy) === line && (q.air!.threshold - q.air!.s) / Math.max(q.v, 50) < 40) ? 'cross' : null; };

const FIRST: readonly Lesson[] = [
  { id: 'hello', title: 'You have the tower', body: () => 'Drag to move over the airport, slide two fingers or right-drag to turn, pinch or scroll to get closer. Arrivals are blue ▼, departures amber ▲. The strip along the bottom is the runway over the next five minutes. Planes appear within half a minute: click one, its tag, or its line in the list.', when: () => '', done: (g) => !!g.selected },
  { id: 'early', title: 'Set the spacing early', body: (id) => `${id} is still far out. Click it and choose Slow down, to buy time before it lands: the gap ahead of its block on the strip grows. The earlier you say it, the more it buys.`, when: (g) => (g.world.stats.landed ? null : find(g, (p) => p.phase === 'pattern' && p.speedMode === 'normal')), done: (g, id) => { const p = g.world.plane(id); return !p || p.speedMode !== 'normal' || p.phase !== 'pattern' || g.world.planes.some((q) => q.phase === 'final' && !q.cleared); }, mark: 'slow' },
  { id: 'land', title: 'Clear them to land', body: (id) => `${id} is lined up for the runway. Click it and choose Clear to land. A plane without a clearance goes around.`, when: (g) => find(g, (p) => p.phase === 'final' && !p.cleared && p.x > 0), done: (g, id) => isLanding(g, id), mark: 'land' },
  { id: 'quiet', title: 'A quiet minute', body: () => 'Nobody needs you until the next plane lands. Press 1× at the top to make time run faster: 2×, then 4×, then back to 1×. Space pauses the game.', when: (g) => (g.speed === 1 && g.world.planes.some((p) => (p.phase === 'pattern' || p.phase === 'final' && p.cleared) && p.x > RUNWAY.length + 3500) && !g.world.planes.some(needy) ? '' : null), done: (g) => g.speed !== 1 || g.world.planes.some(needy) || g.world.planes.some((p) => p.phase === 'flare') },
  { id: 'taxi', title: 'Ready to taxi', body: (id) => `${id} has pushed back from its gate. Click it, choose Taxi to runway, and move over the routes to see each one on the airport.`, when: (g) => find(g, (p) => p.phase === 'ready'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'ready' || p.routed; }, mark: 'taxi' },
  { id: 'exit', title: 'Off the runway quickly', body: (id) => `${id} is slowing down. Click it and choose an exit. An early exit frees the runway sooner; planes pick their own if you leave them to it.`, when: (g) => find(g, (p) => p.phase === 'rollout' && p.v > 30 && !p.exitChosen && !turnedOff(p)), done: (g, id) => { const p = g.world.plane(id); return !p || p.exitChosen || p.phase !== 'rollout' || turnedOff(p); }, mark: 'exit', over: ['go'] },
  { id: 'go', title: 'Find the gap', body: (id) => `${id} is waiting at the runway. Click it: its card says whether it fits, and the outline on the runway strip shows the time it needs. If it fits before the next blue block, clear it for takeoff. If a plane has just landed, line up behind it to save time.`, when: (g) => find(g, (p) => p.phase === 'holding'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'holding' || p.takeoff; }, mark: safest },
  { id: 'squeeze', title: 'Make your own gaps', body: () => 'Slowing or extending an arrival opens room before it; speeding one up opens room behind it. Immediate takeoff saves about ten seconds. If it will not work, send the arrival around: that costs far less than a conflict.', when: (g) => (g.world.stats.departed > 0 ? find(g, (p) => p.phase === 'pattern' || p.phase === 'final') : null), done: () => false },
];

/** Has it been cleared, or gone around, or left? */
function isLanding(g: Game, id: string): boolean { const p = g.world.plane(id); return !p || p.cleared || p.phase === 'goaround'; }
/** Does it leave from a runway nobody lands on? */
const noneLand = (g: Game, p: Plane): boolean => !g.world.flow.arrive.some((e) => lineOf(e) === lineOf(p.rwy));

/** San Francisco: the runways cross, so the lesson is about whose turn it is. */
const CROSSING: readonly Lesson[] = [
  { id: 'hello', title: 'Two runways cross two others', body: () => 'Planes land in pairs on 28L and 28R, and leave from 01L and 01R, which run straight across them. Drag to move, slide two fingers or right-drag to turn, pinch or scroll to get closer. The strip along the bottom has a lane for each runway. Click any plane, its tag, or its line in the list.', when: () => '', done: (g) => !!g.selected },
  { id: 'land', title: 'Clear both of a pair', body: (id) => `${id} is on its way in. Click it and choose Clear to land. Planes come in pairs here, one for each runway.`, when: (g) => find(g, (p) => p.phase === 'final' && !p.cleared), done: (g, id) => isLanding(g, id), mark: 'land', over: ['line', 'go', 'cross'] },
  { id: 'pair', title: 'And the one beside it', body: (id) => `${id} needs a clearance of its own, or it goes around. Clear every plane that comes in, the earlier the better.`, when: (g) => find(g, (p) => p.phase === 'final' && !p.cleared), done: (g, id) => isLanding(g, id), mark: 'land', over: ['line', 'go', 'cross'] },
  { id: 'line', title: 'Get the next one ready', body: (id) => `${id} is waiting at the runway. Nobody lands on this one, so it can wait on the runway itself. Click it and choose Line up and wait.`, when: (g) => find(g, (p) => p.phase === 'holding' && noneLand(g, p)), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'holding' || p.takeoff; }, mark: 'lineup' },
  { id: 'go', title: 'Go between the pairs', body: (id) => `${id} is lined up. It can go once both landing planes are past the crossing, and before the next pair is close. Click it: its card says when it fits. Then clear it for takeoff.`, when: (g) => find(g, (p) => p.phase === 'lined' && !p.takeoff && noneLand(g, p)), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'lined' || p.takeoff; }, mark: safest, most: 150 },
  { id: 'cross', title: 'Across a runway to the gate', body: (id) => `${id} has stopped at a runway it must cross. Click it and choose Cross runway when nobody is about to land or take off there.`, when: (g) => find(g, (p) => toCross(p) && p.v < 0.3 && !p.blockedBy && p.waiting > STEP && !!mayCross(g, p.id)), done: (g, id) => { const p = g.world.plane(id); return !p || !toCross(p); }, mark: mayCross },
  { id: 'squeeze', title: 'Keep it moving', body: () => 'Line up the next departure as soon as one has gone, on both runways. Slowing a pair opens room before it. If a takeoff will not fit, wait: the next gap is about two minutes away.', when: (g) => (g.world.stats.departed > 1 ? '' : null), done: () => false },
];
export const LESSONS: Readonly<Record<string, readonly Lesson[]>> = { 'first-light': FIRST, 'sfo-golden-hour': CROSSING };
