// The whole shift: every plane, the runway, the rules and the score. No drawing happens here, so a
// shift can run in a test. One step is 1/20 s; the same seed and commands give the same shift.
import { KT, NM, typeOf, wakeSeconds } from './aircraft.ts';
import { BASE, comeIn, flown, flyIn, heightAt, LEFT, meets, outFrom, PATTERN_WIDTH, wayIn, type Way } from './approach.ts';
import { Blocks, type Claim } from './blocks.ts';
import { climbOut } from './climb.ts';
import { beforeRunway, headOn } from './headon.ts';
import { along, claimOf, follow, hasten, inTheWayOf, join, makeDrive, plain, reserve, roll, setDrive, square } from './drive.ts';
import { TAKEOFF_POWER, flying, powerFor, rolling, slowing, spool, takeoffRun } from './flight.ts';
import { type P2, clamp, dist, wrap } from './geom.ts';
import { CONNECTORS, type Connector, FLOWS, type Flow, type Line, NODES, RUNWAY, type RunwayEnd, STANDS, beside, direction, heading, lineNamed, LINES, lineOf, offLine, onLine, called } from './network.ts';
import { willCross } from './crossing.ts';
import { crossingAhead, type Exit, openExits, turnedOff, settleExit, waitsInExit } from './exits.ts';
import { bumps, comesPast, struck, tooCloseBehind } from './contact.ts';
import { Lookout } from './lookout.ts'; import { Meetings } from './meeting.ts';
import { bank, halt, nod } from './inertia.ts';
import { committed, holdFor, inFront, offInTime, steerOn } from './entry.ts';
import { longHaul } from './range.ts';
import { watch } from './watch.ts';
import { pushPlan } from './pushback.ts';
import { type Drive, type Phase, type Plane, tailLength } from './plane.ts';
import { Random } from './random.ts';
import { type Choice, type Route, choices, waysHome, findRoute, holdNode, routeBlocks } from './routes.ts';
import { Requests } from './requests.ts';
import type { Scenario } from './scenario.ts';
import { flowAt, grip, type Sky, skyAt, stepWeather } from './weather.ts';
import { Traffic, tooLate } from './traffic.ts';

export const STEP = 1 / 20;
/** This near its stopping place a plane is there: one held by the runway's own ground stands a metre short of the line. */
const AT_LINE = 1.5;
/** Metres before the threshold at which the runway has to be clear, whoever is just leaving it: about 45 ft up. */
const LAST_LOOK = 230;
/** A plane has left the runway once its tail is this far from the centreline. */
const CLEAR_OF_RUNWAY = 52;
/** Metres a departure must be ahead before the next plane may use the runway: 6,000 ft. */
export const RUNWAY_GAP = 1829;
/** Metres behind another plane on final at which a pilot gives up and goes around. */
const BREAK_OFF = 1750;

export type EventKind = 'landed' | 'departed' | 'gate' | 'gap' | 'conflict' | 'goaround' | 'wake' | 'late' | 'curfew' | 'crash' | 'note' | 'switch' | 'request' | 'run' | 'hour' | 'sky';
export interface GameEvent { at: number; kind: EventKind; planes: string[]; text: string; points: number }
export interface RadioLine { at: number; from: 'tower' | 'pilot' | 'ground'; plane: string; text: string }
export interface RunwayUse { plane: string; line: string; from: number; to: number | null; kind: 'land' | 'depart' | 'cross' }
export interface Alert { planes: string[]; text: string; severe: boolean }

export class World {
  readonly random: Random;
  readonly blocks = new Blocks();
  readonly planes: Plane[] = [];
  readonly events: GameEvent[] = [];
  readonly radio: RadioLine[] = [];
  readonly uses: RunwayUse[] = []; private readonly using = new Map<string, RunwayUse>();
  readonly traffic: Traffic;
  requests: Requests;
  scenario: Scenario;
  time = 0;
  /** Shift time at which the player took over; what came before does not count. */
  opened = 0;
  score = 0;
  /** Who lands and leaves where, just now. */
  flow: Flow;
  flowName: string;
  alerts: Alert[] = [];
  over: 'crash' | 'relieved' | 'done' | null = null;
  crash: { x: number; z: number; planes: string[] } | null = null;
  headwind: number;
  stats = { landed: 0, departed: 0, goarounds: 0, conflicts: 0, bestGap: Infinity, onTime: 0, delays: 0 };
  /** Shift time at which the wind turned, while the old runway is still being emptied. */
  turning: number | null = null;
  /** The way the airport is turning to, and the turn it has been told to expect. */
  turnTo: string | null = null; warnedOf: string | null = null; /** The weather it has been told to expect. */ toldOf: string | null = null;
  /** The weather of this moment, and how wet the runways are, from 0 to 1. */
  sky: Sky; wet: number; readonly skySeed: number;
  /** The end of a runway now in use, for saying its name. */
  inUse(l: Line): RunwayEnd { return [...this.flow.arrive, ...this.flow.depart].find((e) => lineOf(e) === l) ?? l.high; }
  readonly departures = new Map<Line, { plane: Plane; at: number }>();
  /** The first of the runways planes land on. */
  get end(): RunwayEnd { return this.flow.arrive[0]!; }
  /** The takeoffs whose wake still lies over this plane's runway: its own, and one close beside it. */
  rolls(p: Plane): { plane: Plane; at: number }[] { const l = lineOf(p.rwy); return [...this.departures].filter(([m]) => m === l || beside(l, m)).map(([, d]) => d); }
  private warned = new Map<string, number>();

  constructor(scenario: Scenario, seed = scenario.seed) {
    this.scenario = scenario;
    this.random = new Random(seed);
    const { cloud, fog, rain = 0, wind, gust, changes } = scenario; this.skySeed = seed; this.sky = changes ? skyAt(seed, scenario.start) : { cloud, fog, rain, wind, gust }; this.wet = Math.min(1, this.sky.rain * 2.2);
    this.flowName = changes ? flowAt(seed, scenario.start) : scenario.runway; this.flow = FLOWS[this.flowName]!;
    this.headwind = (changes ? Math.round(this.sky.wind) : wind) * KT;
    this.traffic = new Traffic(this); this.requests = new Requests(seed);
  }

  /** Hands a running airport to the player: keeps the planes, forgets the record. */
  handOver(): void {
    this.opened = this.time; this.score = 0; this.events.length = this.radio.length = this.uses.length = 0; this.using.clear();
    this.stats = { landed: 0, departed: 0, goarounds: 0, conflicts: 0, bestGap: Infinity, onTime: 0, delays: 0 };
    for (const p of this.planes) p.waiting = 0;
    this.requests = new Requests(this.scenario.seed);
  }
  /** Carries on after the end, without a clock and by the timetable. Two planes that met are towed away. */
  keepOn(): void {
    for (const id of this.crash?.planes ?? []) { const i = this.planes.findIndex((p) => p.id === id); this.blocks.releaseAll(id); this.pushed.delete(id); if (i >= 0) this.planes.splice(i, 1); }
    this.crash = null; this.over = null; this.alerts = [];
    this.scenario = { ...this.scenario, minutes: Infinity, curfew: null, lives: undefined, asScheduled: true, extended: true };
    this.traffic.resume();
  }
  /** Seconds until something happens, when nobody is moving; otherwise 0. */
  get quiet(): number { return this.scenario.asScheduled && this.turning === null && this.planes.every((p) => p.phase === 'parked' || p.phase === 'gate' && p.due > 1e8) ? Math.max(0, this.traffic.quietFor) : 0; }
  /** Clock time in seconds since midnight. */
  get clock(): number { return this.scenario.start + this.time - this.opened; }
  plane(id: string): Plane | undefined { return this.planes.find((p) => p.id === id); }

  // ---- making planes
  newPlane(id: string, airline: string, typeId: string, arrival: boolean, stand: string, due: number): Plane {
    const type = typeOf(typeId);
    const load = this.random.between(0.94, 1.03);
    return {
      id, airline, city: '', type, arrival, rwy: arrival ? this.end : this.flow.depart[0]!, phase: arrival ? 'pattern' : 'gate', since: this.time, born: this.time,
      x: 0, z: 0, alt: 0, h: 0, pitch: 0, roll: 0, steer: 0, v: 0, climb: 0,
      power: 0, flaps: 0, gear: 1, brakes: 0, spoilers: 0, reverse: 0,
      mass: (arrival ? type.landingMass : type.takeoffMass) * load,
      stand, drive: null, air: null, held: new Set(), speedMode: 'normal', cleared: false, exit: null, exitChosen: false,
      hustle: false, routed: false, holdPosition: false, takeoff: false, crossTo: null, lineupSpot: 0, waiting: 0,
      blockedBy: null, due, leave: this.random.pick([-0.5, -0.2, 0, 0.25, 0.6]), asked: 0, touchdown: null, delay: 0, goarounds: 0, timeline: {},
    };
  }

  /** On its way in, with this much still to fly. */
  addArrival(p: Plane, way: Way, left = LEFT, end = this.end): void {
    p.rwy = end; p.air = comeIn(end, way, left);
    const q = p.air.path.at(p.air.s);
    p.x = q.x; p.z = q.z; p.h = q.h; p.alt = heightAt(end, p.air, left); p.v = 200 * KT; p.power = 0.2; p.gear = 0;
    this.planes.push(p);
    this.say(p, `${p.id}, inbound runway ${end}`);
  }

  addAtGate(p: Plane): void {
    const s = STANDS[p.stand]!;
    p.x = s.stop[0]; p.z = s.stop[1]; p.h = s.heading; p.phase = 'gate';
    this.takeStand(p);
    this.planes.push(p);
  }
  private takeStand(p: Plane): void { this.blocks.take(`s:${p.stand}`, p.id); p.held.add(`s:${p.stand}`); }

  // ---- talking
  say(p: Plane, text: string): void { this.radio.push({ at: this.time, from: 'pilot', plane: p.id, text: called(text) }); }
  tell(p: Plane, text: string): void { this.radio.push({ at: this.time, from: 'tower', plane: p.id, text: called(text) }); }
  /** Somebody else has the ground, so pilots ask for the way on another frequency. */ helped = false;
  /** The assistant, to the player: heard, but meant for no plane. */
  advise(text: string): void { this.radio.push({ at: this.time, from: 'ground', plane: '', text }); }
  note(kind: EventKind, planes: string[], text: string, points: number): void {
    this.events.push({ at: this.time, kind, planes, text, points });
    this.score = Math.max(0, this.score + points);
    const more = this.requests.heard(this.events.at(-1)!); if (more) this.note('run', [], more.text, more.points);
  }
  /** A penalty for one pair of planes, at most once in a while. */
  warn(kind: EventKind, planes: string[], text: string, points: number, every = 45): void {
    if (this.over) return;
    const key = `${kind}:${[...planes].sort().join()}`;
    const last = this.warned.get(key) ?? -1e9; this.warned.set(key, this.time); // one that goes on is still the same one
    if (this.time - last < every) return;
    // a roll behind a heavy can break two rules at once: that is one close call
    const pair = `close:${[...planes].sort().join()}`;
    if ((kind === 'conflict' || kind === 'wake') && this.time - (this.warned.get(pair) ?? -1e9) > 5) { this.stats.conflicts++; this.warned.set(pair, this.time); }
    this.note(kind, planes, text, points);
    if (!this.over && this.stats.conflicts >= (this.scenario.lives ?? Infinity)) this.over = 'relieved';
  }
  enter(p: Plane, phase: Phase): void {
    p.timeline[p.phase] = (p.timeline[p.phase] ?? 0) + this.time - p.since;
    p.phase = phase; p.since = this.time; p.waiting = 0; p.asked = this.time;
  }

  // ---- ground rules
  /** What everyone on the ground holds and still needs. Never cached across a change of route. */
  claims = (): readonly Claim[] => this.planes.flatMap((p): Claim[] => {
    if (p.phase === 'push') {
      const q = this.pushed.get(p.id)!;
      return [{ id: p.id, held: p.held, ahead: [`n:${q.node}`, ...routeBlocks(q.route).map((b) => b.id)].filter((b) => !p.held.has(b)) }];
    }
    if (p.phase === 'entering' || p.phase === 'lined' || p.phase === 'roll') return [{ id: p.id, held: p.held, ahead: [] }];
    return p.drive ? [claimOf(p)] : [];
  });

  /** On the runway, or about to be. */
  private landing(p: Plane): boolean { return (p.phase === 'final' && p.cleared && p.air!.threshold - p.air!.s < 3400) || p.phase === 'flare' || p.phase === 'rollout'; }
  /** Ground just off the runway stays free for a plane about to leave it. */
  kept = (block: string, id: string): string | undefined => {
    const asks = this.plane(id), down = asks?.phase === 'rollout' ? asks.touchdown ?? 0 : null;
    for (const p of this.planes) {
      if (p.id === id || !p.exit || p.drive?.brakeFor === id || asks && p.exit === asks.exit && waitsInExit(asks)) continue; // the one it has stopped behind, or that stands in the exit it wants, goes first
      if (down !== null && p.exit === asks!.exit && waitsInExit(p) && claimOf(p).ahead.includes(block)) return p.id; if (down !== null && (p.phase !== 'rollout' || (p.touchdown ?? 0) > down)) continue; // first on the runway, first off it
      if (!this.landing(p) || p.phase === 'final' && asks?.phase === 'taxiIn' && (asks.stood ?? 0) > 45) continue; // one landing after another would keep it waiting for good
      // one that has had to stop there keeps its way as far as the next runway: nobody new sets out across it
      const stuck = p.phase === 'rollout' && p.v < 0.5 && p.drive !== null && p.blockedBy !== null; if (asks?.phase === 'crossing' && !stuck) continue; // told to cross: it must be let off the runway
      const { near, way } = stuck ? { near: beforeRunway(claimOf(p).ahead), way: claimOf(p).ahead } : this.exitBlocks(p);
      // whoever already stands on its way to the gate has to be let out first
      if (near.includes(block) && !inTheWayOf(this, p.id, way).has(id)) return p.id;
    }
    return undefined;
  };
  private exitCache = new Map<string, { near: string[]; way: string[] }>();
  private exitBlocks(p: Plane, exit = p.exit!): { near: string[]; way: string[] } {
    const key = `${exit}:${p.stand}:${p.rwy}:${p.type.id}`;
    const hit = this.exitCache.get(key);
    if (hit) return hit;
    const r = this.routeIn(p, exit), all = r ? routeBlocks(r) : [];
    const list = { near: [`n:H:${exit}`, ...all.filter((b) => b.from < p.type.length + 20).map((b) => b.id)], way: all.map((b) => b.id) };
    this.exitCache.set(key, list);
    return list;
  }

  // ---- leaving the runway
  exitHeading(c: Connector, end: RunwayEnd): number {
    const path = c.exits[end]!.path, a = path[path.length - 1]!;
    return Math.atan2(c.hold[1] - a[1], c.hold[0] - a[0]);
  }
  routeIn(p: Plane, exit: string, prefer?: Readonly<Record<string, number>>): Route | null {
    const c = CONNECTORS[exit]!, s = STANDS[p.stand]!;
    return findRoute({ from: holdNode(exit), heading: this.exitHeading(c, p.rwy), to: s.node, span: p.type.span, prefer })
      ?? findRoute({ from: holdNode(exit), heading: this.exitHeading(c, p.rwy), to: s.node, span: p.type.span, prefer, crossing: true });
  }
  routesIn(p: Plane, exit: string): Choice[] {
    const c = CONNECTORS[exit]!, to = STANDS[p.stand]!.node, search = { from: holdNode(exit), heading: this.exitHeading(c, p.rwy), to, span: p.type.span };
    return waysHome(search, `Gate ${p.stand}`);
  }

  /** Would the way in from an exit run head-on into somebody already on the move? */
  private meets(p: Plane, near: readonly string[], way: readonly string[]): boolean {
    const mine: Claim = { id: p.id, held: new Set(near), ahead: way.filter((b) => !near.includes(b)) };
    return this.claims().some((c) => c.id !== p.id && this.plane(c.id)!.phase !== 'rollout' && headOn(mine, c));
  }
  /** Exits this plane could still make, nearest first. `brake` in m/s2. */
  exits(p: Plane, brake = 2.1): Exit[] { return openExits(this, p, brake * grip(this)); }
  /** The exit a crew would pick by itself: soon, comfortable, free, and on the gate's side. */
  usualExit(p: Plane): string | null {
    const side = onLine(lineOf(p.rwy), ...STANDS[p.stand]!.stop)[1] > 0 ? 1 : -1;
    const list = this.exits(p, p.phase === 'rollout' ? 2.4 : 1.75);
    const good = list.map((e) => {
      const c = CONNECTORS[e.id]!, r = this.routeIn(p, e.id);
      const { near, way } = this.exitBlocks(p, e.id);
      const met = (b: string) => this.blocks.blocker(b, p.id) !== undefined;
      const busy = (near.some(met) ? 2500 : 0) + (way.slice(0, 9).some(met) ? 700 : 0);
      const speedy = c.exits[p.rwy]!.speed > 15 ? -250 : 0;
      return { id: e.id, cost: (this.meets(p, near, way) ? 6000 : 0) + Math.abs(e.at - (list[0]?.at ?? 0)) * 0.9 + (r?.length ?? 9000) * 0.35 + (c.side === side ? 0 : 1500) + busy + speedy };
    }).sort((a, b) => a.cost - b.cost);
    return good[0]?.id ?? this.exits(p, 9).at(-1)?.id ?? null;
  }

  /** A route belongs to its exit: with another exit the pilot needs a new one. */
  takeExit(p: Plane, exit: string | null): void {
    if (exit !== p.exit && this.chosenIn.delete(p.id)) p.routed = false;
    p.exit = exit;
  }
  /** The way from the runway to the gate. */
  buildRollout(p: Plane): void {
    const c = CONNECTORS[p.exit!]!, e = c.exits[p.rwy]!;
    const route = this.chosenIn.get(p.id) ?? this.routeIn(p, c.id);
    if (!route) throw new Error(`no way from ${c.id} to gate ${p.stand}`);
    const runway = plain([[p.x, p.z], e.path[0]!, ...e.path.slice(1), c.hold]);
    const u0 = Math.hypot(e.path[0]![0] - p.x, e.path[0]![1] - p.z);
    const uHold = runway.points.slice(1).reduce((n, q, i) => n + dist(runway.points[i]!, q), 0);
    const way = join(runway, along(route), this.standLead(p));
    const zones = [{ from: 0, to: u0, speed: 120 }, { from: u0, to: uHold - 14, speed: e.speed * (p.hustle ? 1.15 : 1) }];
    const d = makeDrive(way, { radius: 26, zones, brake: 0.95 }); if (p.hustle) hasten(d);
    // on the runway itself braking is harder than on a taxiway: loosen the limits ahead of the turn
    const slow = p.hustle ? 2.7 * grip(this) : 1.9;
    for (let i = d.path.indexAt(d.path.sOf(u0)) - 1; i >= 0; i--) {
      d.limits[i] = Math.sqrt(d.limits[i + 1]! ** 2 + 2 * slow * (d.path.ss[i + 1]! - d.path.ss[i]!));
    }
    p.drive = null;
    setDrive(p, d, this.blocks);
    p.v = Math.max(p.v, 0);
    this.stopWhereDue(p);
  }
  standLead(p: Pick<Plane, 'stand'>) {
    const s = STANDS[p.stand]!, back: P2 = [s.stop[0] - Math.cos(s.heading) * 48, s.stop[1] - Math.sin(s.heading) * 48];
    const node = NODES[s.node]!;
    const points: P2[] = dist(node, back) > 6 && dist(node, s.stop) > 52 ? [node, back, s.stop] : [node, s.stop];
    const L = points.slice(1).reduce((n, q, i) => n + dist(points[i]!, q), 0);
    return { points, spans: [{ id: `s:${s.id}`, from: 20, to: L }], nodes: [], route: null };
  }

  /** Where a taxiing plane must stop for want of an instruction. */
  stopWhereDue(p: Plane): void {
    const d = p.drive!;
    d.stopAt = d.path.length - (p.arrival ? 0 : p.type.nose + 2);
    // a crossing ahead: hold short until cleared
    const next = crossingAhead(p);
    if (next) d.stopAt = next.s - p.type.nose - 2;
    if (!p.routed && !this.scenario.assist && p.arrival) {
      const hold = d.nodes[0];
      if (hold) d.stopAt = Math.min(d.stopAt, hold.s + tailLength(p) + 12);
    }
  }

  // ---- giving a moving or waiting plane another way
  readonly chosenIn = new Map<string, Route>();

  /** The next junction where the plane can still be sent another way. */
  decision(p: Plane): { node: string; heading: number; s: number } | null {
    const d = p.drive;
    if (!d || d.reverse) return null;
    const reach = d.s + p.type.nose + (p.v * p.v) / (2 * d.brake) + 8;
    const i = d.nodes.findIndex((n) => n.s > reach);
    if (i < 0) return null;
    const n = d.nodes[i]!;
    return { node: n.id, heading: d.path.at(n.s - 1).h, s: n.s };
  }

  /** Routes on offer now. */
  taxiChoices(p: Plane): Choice[] {
    if (p.arrival) {
      const off = p.phase === 'taxiIn' || turnedOff(p);
      if (!off) return p.exit && ['pattern', 'final', 'flare', 'rollout'].includes(p.phase) ? this.routesIn(p, p.exit) : [];
      const at = this.decision(p);
      if (!at) return [];
      const search = { from: at.node, heading: at.heading, to: STANDS[p.stand]!.node, span: p.type.span };
      return waysHome(search, `Gate ${p.stand}`);
    }
    if (p.phase !== 'ready' && p.phase !== 'taxiOut') return [];
    const at = this.decision(p);
    if (!at) return [];
    return this.departureChoices(p, at.node, at.heading);
  }
  departureChoices(p: Plane, from: string, heading: number): Choice[] {
    const side = STANDS[p.stand]!.stop[1] < 0 ? -1 : 1, many = this.flow.depart.length > 1, over = LINES.length > 1 && side < 0, out: Choice[] = [], far = this.mustUse(p) !== null; // from the north side every way goes over a runway
    for (const [i, s] of this.flow.spots.filter((q) => !q.spare && (!q.from || q.from === side) && far === !!q.big).entries()) {
      const crossing = !!s.crossing;
      if (!crossing && !this.longEnough(p, s.at)) continue;
      const label = crossing ? `${many ? `${s.end} at ` : ''}${s.at} · ${far ? 'long haul' : 'full length'}` : `${many ? `${s.end} at ` : ''}${s.at} · ${Math.round(this.runwayLeft(s.at) / 0.3048 / 100) * 100} ft`;
      const search = { from, heading, to: holdNode(s.at), span: p.type.span, crossing: crossing || over };
      const found = choices(search, label, crossing || i === 0 && !many ? 2 : 1);
      // the way round that crosses nothing is always on offer beside the ones over the runways
      const round = crossing ? choices({ ...search, crossing: false }, label, 1).filter((c) => found.every((f) => f.id !== c.id)) : [];
      out.push(...[...found, ...round].sort((a, b) => a.route.length - b.route.length));
    }
    return out.slice(0, 4);
  }
  /** The one runway end a long flight may leave from, where the airport keeps one for them. */
  mustUse(p: Plane): RunwayEnd | null { return longHaul(p) ? this.flow.spots.find((s) => s.big)?.end ?? null : null; }
  /** The end a departure leaves from when it joins here. */
  endAt(connector: string): RunwayEnd { return this.flow.spots.find((s) => s.at === connector)?.end ?? this.flow.depart[0]!; }
  runwayLeft(connector: string): number {
    const end = this.endAt(connector), e = CONNECTORS[connector]!.entries[end];
    if (!e) return 0;
    const l = lineOf(end), s = onLine(l, ...e[e.length - 1]!)[0];
    return direction(end) === -1 ? s : l.length - s;
  }
  longEnough(p: Plane, connector: string): boolean {
    // the run plus the first climb, with a safety margin
    return this.runwayLeft(connector) > (takeoffRun(p.type, p.mass, this.headwind, 1) + 350) * 1.15;
  }

  /** The shortest runway on offer that this type leaves from with room to spare, on the reduced power crews prefer. */
  suggested(p: Plane, offered: readonly Choice[]): string | null {
    const need = takeoffRun(p.type, p.mass, this.headwind) * 1.15 + 350, left = (c: Choice) => this.runwayLeft(c.target.slice(2));
    return offered.filter((c) => left(c) > need).sort((a, b) => left(a) - left(b))[0]?.target ?? null;
  }

  /** Would this route leave everyone able to finish? */
  routeBlocked(p: Plane, route: Route): string | null {
    const mine = routeBlocks(route).map((b) => b.id);
    const claims = this.claims().map((c) => (c.id === p.id ? { ...c, ahead: mine.filter((b) => !p.held.has(b)) } : c));
    if (this.blocks.safe(claims)) return null;
    return mine.map((b) => this.blocks.blocker(b, p.id)).find((o) => o) ?? 'other traffic';
  }

  assign(p: Plane, route: Route): void {
    const d = p.drive!;
    const at = this.decision(p)!;
    const kept: P2[] = [[p.x, p.z]];
    for (let s = d.s + 6; s < at.s - 1; s += 6) { const q = d.path.at(s); kept.push([q.x, q.z]); }
    kept.push(NODES[at.node]!);
    const before = plain(kept);
    // the stretch to the junction keeps its blocks
    const L = kept.slice(1).reduce((n, q, i) => n + dist(kept[i]!, q), 0);
    const rear = tailLength(p);
    const behind = d.spans.filter((b) => b.to > d.s - rear && b.from < at.s)
      .map((b) => ({ id: b.id, from: b.from - d.s, to: Math.min(L, b.to - d.s) }));
    // and its hold lines: a plane waiting to cross still waits, whatever its new route
    const nodes = d.nodes.filter((n) => n.s > d.s + 1 && (route.legs.length ? n.s < at.s - 1 : n.s <= at.s)).map((n) => ({ id: n.id, u: n.s - d.s }));
    const way = join({ ...before, spans: behind, nodes }, ...(route.legs.length ? [along(route)] : []), ...(p.arrival ? [this.standLead(p)] : []));
    const speed = p.v, target = route.nodes.at(-1)!;
    if (!p.arrival && target.startsWith('H:')) p.rwy = this.endAt(target.slice(2));
    // still coming off the runway: the exit's own speed holds as far as its hold line
    const line = at.node.startsWith('H:') ? L : nodes.find((n) => n.id.startsWith('H:'))?.u, zones = p.phase === 'rollout' && line ? [{ from: 0, to: line - 14, speed: CONNECTORS[p.exit!]!.exits[p.rwy]!.speed }] : [];
    const d2 = makeDrive(way, { radius: 26, zones }); if (p.hustle) hasten(d2); setDrive(p, d2, this.blocks);
    p.v = speed;
    p.routed = true;
    p.holdPosition = false;
    this.stopWhereDue(p);
  }

  // ---- pushing back
  private tryPush(p: Plane): void {
    if (tooLate(this)) p.due = 1e9;
    if (this.time < p.due || this.turning !== null) return;
    if (this.planes.filter((q) => !q.arrival && ['push', 'ready', 'taxiOut', 'holding'].includes(q.phase)).length >= this.scenario.queue) return;
    const plan = pushPlan(this, p);
    if (!plan) throw new Error(`gate ${p.stand} has no way to push back a ${p.type.id}`);
    p.waiting += STEP * 10;
    for (const b of plan.blocks) {
      if (p.held.has(b)) continue;
      const by = this.blocks.blocker(b, p.id) ?? this.kept(b, p.id);
      if (by) { p.blockedBy = by; return; }
    }
    // an arrival already stopped on its way through here goes first, and so does a neighbour already backing out
    const first = this.planes.find((q) => q.phase === 'push' && Math.hypot(q.x - p.x, q.z - p.z) < 60 || q.phase === 'taxiIn' && q.v < 0.5 && q.drive && this.time - q.since > 60 && claimOf(q).ahead.some((b) => plan.blocks.includes(b)));
    if (first) { p.blockedBy = first.id; return; }
    const after: Claim = { id: p.id, held: new Set(plan.blocks), ahead: routeBlocks(plan.route).map((b) => b.id).filter((b) => !plan.blocks.includes(b)) };
    if (!this.blocks.safe([...this.claims(), after], p.id, plan.blocks)) { p.blockedBy = 'traffic'; return; }
    // nor does anybody back out into the only way in of a plane that is landing: it would have to wait for them on the runway
    const met = this.planes.find((q) => { if (!q.exit || !this.landing(q)) return false; const { near, way } = this.exitBlocks(q); return headOn(after, { id: q.id, held: new Set(near), ahead: way.filter((b) => !near.includes(b)) }); });
    if (met) { p.blockedBy = met.id; return; }
    const end = plan.way.points[plan.way.points.length - 1]!, wb = p.type.wheelbase, past = comesPast(p, end[0] + Math.cos(plan.heading) * wb, end[1] + Math.sin(plan.heading) * wb, plan.heading, this.planes);
    if (past) { p.blockedBy = past.id; return; } // the two would stand nose to nose
    for (const b of plan.blocks) { this.blocks.take(b, p.id); p.held.add(b); }
    p.blockedBy = null;
    p.drive = makeDrive(plan.way, plan.options);
    p.drive.clearTo = Infinity;
    this.pushed.set(p.id, { blocks: plan.blocks, node: plan.node, heading: plan.heading, route: plan.route });
    this.enter(p, 'push'); this.say(p, `${p.id}, gate ${p.stand}, pushing back`);
  }
  private pushed = new Map<string, { blocks: string[]; node: string; heading: number; route: Route }>();

  private finishPush(p: Plane): void {
    const q = this.pushed.get(p.id)!;
    this.pushed.delete(p.id);
    // hold only what the plane now covers, from the tail to the junction ahead
    const node = NODES[q.node]!;
    const L = dist([p.x, p.z], node);
    const lane = q.blocks.filter((b) => b !== `s:${p.stand}` && b !== `n:${q.node}`);
    this.blocks.release(`s:${p.stand}`, p.id); p.held.delete(`s:${p.stand}`);
    const rear = tailLength(p);
    const spans = [
      ...lane.slice().reverse().map((id, i, all) => ({ id, from: -rear + (i * (rear + L - 20)) / all.length, to: -rear + ((i + 1) * (rear + L - 20)) / all.length })),
    ];
    const way = join({ points: [[p.x, p.z], node], spans, nodes: [], route: null }, along(q.route));
    halt(p);
    setDrive(p, makeDrive(way, { radius: 26 }), this.blocks);
    p.drive!.clearTo = Math.max(p.drive!.clearTo, 0);
    this.enter(p, 'ready');
    p.delay = 9; // the tug unhooks and gets out of the way first
    if (!this.helped) this.say(p, `${p.id}, gate ${p.stand}, ready to taxi`);
  }

  // ---- onto the runway
  private goingOn: Plane[] = [];
  startEntering(p: Plane): void {
    const c = this.holdingAt(p)!, l = lineOf(p.rwy), entry = c.entries[p.rwy]!;
    const far: P2 = offLine(l, direction(p.rwy) === -1 ? -1500 : l.length + 1500, 0);
    const rear = tailLength(p);
    const old = p.drive!; this.atHold.set(p.id, old);
    const behind = old.spans.filter((b) => b.to > old.s - rear).map((b) => ({ id: b.id, from: b.from - old.s, to: b.to - old.s }));
    const a: P2 = [p.x, p.z];
    const { points, straight: u } = steerOn(p, [a, c.hold, ...entry, far]);
    const drive = makeDrive({ ...plain(points), spans: behind }, { radius: 26, zones: [{ from: u + 4, to: 1e9, speed: 400 }] });
    setDrive(p, drive, this.blocks);
    drive.clearTo = Infinity;
    p.lineupSpot = drive.path.sOf(u) + 18;
    drive.stopAt = p.lineupSpot;
    p.holdPosition = false;
    this.goingOn = [...this.goingOn.filter((q) => q.phase === 'entering'), p];
    this.enter(p, 'entering');
  }
  /** How planes stood at the hold line before they were sent off, should they be called back. */
  private readonly atHold = new Map<string, Drive>();
  /** Metres from where it stood: called back again and again, it would creep over the line. */
  private gone(p: Plane, d: Drive): number { const q = d.path.at(d.s); return Math.hypot(q.x - p.x, q.z - p.z); }
  /** False when it is already on its way: then it lines up and waits. */
  cancelTakeoff(p: Plane): boolean {
    p.takeoff = false; p.hustle = false;
    const d = p.drive!, before = this.atHold.get(p.id);
    if (p.phase === 'entering' && !committed(p) && before && this.gone(p, before) < 2) { setDrive(p, before, this.blocks); this.enter(p, 'holding'); return true; }
    if (p.phase === 'entering') d.stopAt = Math.max(p.lineupSpot, d.s + (p.v * p.v) / 1.6);
    return p.phase === 'lined';
  }
  holdingAt(p: Plane): Connector | null {
    const id = p.drive?.nodes.at(-1)?.id;
    return p.phase === 'holding' && id?.startsWith('H:') ? CONNECTORS[id.slice(2)]! : null;
  }

  // ---- the runway
  /** Is any part of the plane on the runway: its own, or the one asked about? */
  onRunway(p: Plane, l: Line = lineOf(p.rwy)): boolean {
    if (p.alt > 1 && p.phase !== 'flare') return false;
    if (['gate', 'push', 'ready', 'parked', 'pattern', 'final', 'goaround'].includes(p.phase)) return false;
    const c = Math.cos(p.h), n = Math.sin(p.h), back = tailLength(p), nose = onLine(l, p.x + c * p.type.nose, p.z + n * p.type.nose)[1], tail = onLine(l, p.x - c * back, p.z - n * back)[1], s = onLine(l, p.x, p.z)[0];
    if (Math.min(Math.abs(nose), Math.abs(tail)) > CLEAR_OF_RUNWAY && Math.sign(nose) === Math.sign(tail)) return false;
    return s > -80 && s < l.length + 80;
  }
  /** The runway a plane is on its way across. */
  crossingLine(p: Plane): Line | null { return p.phase !== 'crossing' ? null : p.crossTo ? lineNamed(CONNECTORS[p.crossTo]!.line) : lineOf(p.rwy); }
  occupants(except?: Plane, l: Line = except ? lineOf(except.rwy) : RUNWAY): Plane[] { return this.planes.filter((p) => p !== except && (this.onRunway(p, l) || p.phase === 'entering' && lineOf(p.rwy) === l || this.crossingLine(p) === l)); }
  /** Who is coming along another runway and will go over this plane's one in front of it. */
  acrossFrom(p: Plane): Plane | undefined { return this.planes.find((q) => q !== p && willCross(q, lineOf(p.rwy))); }

  /** Games saved before `using` was kept have only the list. */
  resume(): void { for (const u of this.uses) if (u.to === null && !this.using.has(u.plane)) this.using.set(u.plane, u); }
  private track(p: Plane, on: boolean): void {
    const open = this.using.get(p.id); if (on === !!open) return;
    if (open) { open.to = this.time; this.using.delete(p.id); return; }
    const use: RunwayUse = { plane: p.id, line: (this.crossingLine(p) ?? lineOf(p.rwy)).id, from: this.time, to: null, kind: p.phase === 'crossing' ? 'cross' : p.arrival ? 'land' : 'depart' }; this.uses.push(use); this.using.set(p.id, use);
  }

  goAround(p: Plane, why: string, points: number): void {
    if (p.phase !== 'final' && p.phase !== 'pattern') return;
    p.cleared = false; p.exit = null; p.exitChosen = false; p.goarounds++;
    this.chosenIn.delete(p.id); p.routed = false;
    this.stats.goarounds++;
    // back to its own runway, unless low cloud has closed that one to landings
    const from = lineOf(p.rwy), end = this.flow.arrive.find((e) => beside(from, lineOf(e)) && !this.flow.arrive.includes(p.rwy)) ?? p.rwy, l = lineOf(end), d = direction(end), past = d === -1 ? -3600 : l.length + 3600;
    const side = p.air!.side;
    p.air = { ...wayIn(end, [[p.x, p.z], ...meets(p, 0, from), offLine(from, past - (l === from ? 0 : onLine(l, ...offLine(from, 0, 0))[0]), 0), offLine(l, past + d * 200, PATTERN_WIDTH * side)], BASE + 1500, side), flown: flown(p) };
    p.rwy = end; p.speedMode = 'normal';
    this.enter(p, 'goaround');
    this.say(p, `${p.id}, going around`);
    this.note('goaround', [p.id], why, points);
  }

  // ---- one step
  step(): void {
    if (this.over) return;
    this.time += STEP;
    const tick = Math.round(this.time / STEP);
    stepWeather(this, tick);
    this.traffic.step(tick);
    for (const p of this.planes) this.move(p, tick);
    this.leaveScene(); if (tick % 20 === 0) this.requests.step(this);
    this.meetings.step(tick); if (tick % 5 === 0) this.alerts = watch(this);
    const hit = struck(this.planes, (p) => this.onRunway(p), (a, b) => this.lookout.past(a, b));
    if (hit) { const [p, q] = hit; this.crash = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, planes: [p.id, q.id] }; this.note('crash', [p.id, q.id], `${p.id} and ${q.id} collided`, -1000); this.over = 'crash'; }
    if (this.time - this.opened >= this.scenario.minutes * 60 && !this.over) this.over = 'done';
  }

  private readonly lookout = new Lookout(this); readonly meetings = new Meetings(this);
  private ground(p: Plane, tick: number, options: Parameters<typeof roll>[2] = {}): void {
    this.lookout.look(p, tick);
    roll(p, STEP, p.hustle ? { accel: 0.95, ...options } : options);
    p.power = spool(p.power, p.v < 0.5 && !p.holdPosition ? 0.09 : 0.075, STEP);
  }

  private move(p: Plane, tick: number): void {
    const gust = this.sky.gust * Math.sin(this.time * 1.7 + p.born) * Math.sin(this.time * 0.6 + p.x * 0.001);
    switch (p.phase) {
      case 'gate': if (tick % 10 === 0) this.tryPush(p); break;
      case 'parked': p.power = spool(p.power, 0, STEP); break;
      case 'pattern': case 'final': case 'goaround': this.inbound(p, gust); break;
      case 'flare': this.flare(p, gust); break;
      case 'rollout': this.rollout(p, tick); break;
      case 'taxiIn': case 'crossing': this.taxiIn(p, tick); break;
      case 'push': {
        const d = p.drive!;
        roll(p, STEP);
        if (d.path.length - d.s < 0.4 && p.v === 0) this.finishPush(p);
        break;
      }
      case 'ready':
        p.delay -= STEP;
        this.waitFor(p, p.delay < 0 && !p.routed, `${p.id}, still waiting for taxi`);
        if (p.routed && p.delay < 0) { this.enter(p, 'taxiOut'); this.stopWhereDue(p); }
        else if (this.scenario.assist && p.delay < -8) p.routed = true;
        break;
      case 'taxiOut': {
        this.ground(p, tick);
        const d = p.drive!;
        if (p.v > 0 || d.stopAt - d.s > AT_LINE) break;
        if (crossingAhead(p)) this.waitFor(p, true, `${p.id}, holding short, ready to cross`, 45);
        else {
          this.enter(p, 'holding'); p.hustle = false;
          this.say(p, `${p.id}, holding short ${d.nodes.at(-1)!.id.slice(2)}, ready`);
        }
        break;
      }
      case 'holding':
        if (p.v > 0) { p.pull = -0.8; p.v = Math.max(0, p.v - 0.8 * STEP); p.x += Math.cos(p.h) * p.v * STEP; p.z += Math.sin(p.h) * p.v * STEP; } else halt(p); // called back just as it moved off
        this.waitFor(p, true, `${p.id}, still ready at ${p.drive!.nodes.at(-1)!.id.slice(2)}`, 75);
        if (p.takeoff) this.startEntering(p);
        break;
      case 'entering': case 'lined': case 'roll': this.takeoff(p, tick); break;
      case 'climb': climbOut(p, gust, this.headwind, STEP); break;
    }
    this.track(p, this.onRunway(p) && p.phase !== 'taxiOut' && p.phase !== 'holding');
  }

  private waitFor(p: Plane, waiting: boolean, call: string, patience = 60): void {
    if (!waiting) return;
    p.waiting += STEP;
    if (p.waiting > patience && this.time - p.asked > patience) {
      p.asked = this.time;
      this.say(p, call);
      this.stats.delays++;
      if (p.waiting < patience * 3.5) this.note('late', [p.id], `${p.id} kept waiting`, -10); // three times, then the point is made
    }
  }

  private inbound(p: Plane, gust: number): void {
    const a = p.air!;
    if (p.phase === 'goaround') {
      p.gear = Math.max(0, p.gear - STEP * 0.1);
      const full = p.alt < 780;
      if (full) {
        const air = p.v + this.headwind;
        p.climb += (clamp(0.13 - (p.alt > 640 ? 0.09 : 0), 0, 0.14) - p.climb) * (1 - Math.exp(-STEP / 1.8));
        p.flaps = Math.max(0.35, p.flaps - STEP * 0.05); p.spoilers = 0;
        const shape = { mass: p.mass, airspeed: air, climb: p.climb, power: p.power, flaps: p.flaps, gear: p.gear, speedbrake: 0 };
        p.power = spool(p.power, air > 190 * KT ? powerFor(p.type, shape) : 1, STEP);
        p.v += flying(p.type, { ...shape, power: p.power }) * STEP;
        a.s += p.v * Math.cos(p.climb) * STEP; p.alt += p.v * Math.sin(p.climb) * STEP;
        const q = a.path.at(a.s); p.x = q.x; p.z = q.z; p.h = wrap(p.h + wrap(q.h - p.h) * STEP * 1.4);
        nod(p, p.climb + 0.09, 1, STEP);
        const next = a.path.at(a.s + 60);
        bank(p, clamp(Math.atan((p.v * p.v * wrap(next.h - q.h)) / 60 / 9.81), -0.45, 0.45), 1, STEP);
        return;
      }
      this.enter(p, 'pattern');
    }
    flyIn(p, this.headwind, gust, STEP);
    const toGo = a.threshold - a.s;
    if (p.phase === 'pattern' && Math.abs(this.across(p)) < 60 && toGo < a.base - 400) {
      this.enter(p, 'final');
      this.say(p, `${p.id}, ${Math.round(toGo / NM)} mile final`);
    }
    if (p.phase !== 'final') return;
    if (p.cleared && !p.exit) p.exit = this.usualExit(p);
    if (!p.cleared && toGo < 1.6 * NM && this.time - p.asked > 14) { p.asked = this.time; this.say(p, `${p.id}, short final, confirm cleared to land?`); }
    if (!p.cleared && toGo < 0.5 * NM) { this.goAround(p, `${p.id} was never cleared to land`, -120); return; }
    const close = this.planes.find((q) => q !== p && q.phase === 'final' && q.rwy === p.rwy && q.air!.threshold - q.air!.s < toGo && toGo - q.air!.threshold + q.air!.s < BREAK_OFF);
    if (close && toGo > 0.34 * NM) { this.goAround(p, `${p.id} broke off: too close to ${close.id}`, -60); return; }
    if (toGo < 0.34 * NM && toGo > 0) {
      const block = this.occupants(p).find((q) => !(q.phase === 'roll' && lineOf(q.rwy) === lineOf(p.rwy) && this.ahead(q) > RUNWAY_GAP && q.v > 60) && !(toGo > LAST_LOOK && offInTime(q, toGo / p.v - 2))) ?? this.acrossFrom(p);
      if (block) { this.goAround(p, `${p.id} went around: ${block.id} on the runway`, -100); return; }
    }
    if (p.alt < 11) {
      this.enter(p, 'flare');
      settleExit(this, p);
    }
  }
  /** Metres past the landing threshold. */
  private ahead(p: Plane): number { return -outFrom(p.rwy, p.x, p.z); }
  /** Metres off the centreline of its runway. */
  across(p: Plane): number { return onLine(lineOf(p.rwy), p.x, p.z)[1]; }
  /** Eases it onto the centreline by a share of what is left. */
  private centre(p: Plane, share: number): void { const l = lineOf(p.rwy), [s, t] = onLine(l, p.x, p.z), at = offLine(l, s, t * (1 - share)); p.x = at[0]; p.z = at[1]; }

  private flare(p: Plane, gust: number): void {
    // sink ever more slowly as the ground nears, engines back to idle
    const sink = Math.max(0.55, 0.32 * p.alt + 0.35);
    const now = -p.v * Math.sin(p.climb);
    const next = now + (sink - now) * Math.min(1, STEP * 1.9);
    p.climb = -Math.asin(clamp(next / p.v, 0, 0.12));
    p.power = spool(p.power, p.alt < 7 ? 0 : p.power, STEP);
    p.v += (-0.55 - (p.alt < 5 ? 0.25 : 0)) * STEP;
    const h = heading(p.rwy);
    p.x += Math.cos(h) * p.v * STEP; p.z += Math.sin(h) * p.v * STEP; this.centre(p, STEP * 0.3);
    p.alt = Math.max(0, p.alt - next * STEP);
    p.h = h;
    bank(p, gust * 0.015, 1, STEP); nod(p, 0.085, 1.7, STEP);
    if (p.alt > 0) return;
    p.touchdown = this.time; p.climb = 0; p.pull = -0.8;
    this.enter(p, 'rollout');
    if (!p.exit || !this.exits(p, p.hustle ? 2.9 : 2.5).some((e) => e.id === p.exit)) {
      const was = p.exit;
      this.takeExit(p, this.usualExit(p));
      if (was && p.exitChosen) this.say(p, `${p.id}, unable ${was}, taking ${p.exit}`);
      p.exitChosen = false;
    }
    this.buildRollout(p);
    this.stats.landed++;
    this.scoreLanding(p);
  }

  private rollout(p: Plane, tick: number): void {
    const d = p.drive!;
    nod(p, 0, 2, STEP); bank(p, 0, 0.5, STEP); // the nose is let down gently
    const air = p.v + this.headwind;
    p.reverse = p.v > 32 ? Math.min(1, p.reverse + STEP * 0.5) : Math.max(0, p.reverse - STEP * 0.5);
    p.spoilers = p.v > 18 ? Math.min(1, p.spoilers + STEP * 1.6) : Math.max(0, p.spoilers - STEP);
    const free = this.time - p.touchdown! > 1.6;
    // no harder braking than it takes to make the exit, and no rolling along slower than needed
    const natural = slowing(p.type, p.mass, air, p.reverse > 0.3 && !p.hustle) * clamp((p.v - 34) / 6, 0, 1);
    this.lookout.look(p, tick);
    roll(p, STEP, { brake: d.s < this.turnOff(p) ? (p.hustle ? 2.9 : 2.2) * grip(this) : d.brake, accel: p.hustle ? (p.v < 15 ? 0.9 : 0) : p.v < 9 ? 0.5 : 0, drag: free ? natural : 0, takes: 1.4 });
    p.power = spool(p.power, p.reverse > 0.5 ? 0.45 : 0.06, STEP);
    if (!this.onRunway(p) && Math.abs(this.across(p)) > 60) {
      p.spoilers = 0; p.reverse = 0;
      this.enter(p, 'taxiIn');
      if (!p.routed && !this.scenario.assist && !this.helped) this.say(p, `${p.id}, clear at ${p.exit}, taxi to gate ${p.stand}?`);
    }
  }
  private turnOff(p: Plane): number {
    const l = lineOf(p.rwy);
    return p.drive!.s + (onLine(l, ...CONNECTORS[p.exit!]!.exits[p.rwy]!.path[0]!)[0] - onLine(l, p.x, p.z)[0]) * direction(p.rwy);
  }

  private taxiIn(p: Plane, tick: number): void {
    const d = p.drive!, before = d.s;
    if (d.path.length - d.s > 90 || p.v > 4) this.ground(p, tick);
    else this.ground(p, tick, { accel: 0.4 });
    if (p.phase === 'taxiIn' && p.routed) square(p, STANDS[p.stand]!.heading, before);
    p.flaps = Math.max(0, p.flaps - STEP * 0.04);
    const stopped = p.v < 0.05 && d.stopAt - d.s < AT_LINE;
    if (p.phase === 'crossing' && p.crossTo && !this.onRunway(p, this.crossingLine(p)!) && this.pastHold(p, p.crossTo)) { p.crossTo = null; this.enter(p, p.arrival ? 'taxiIn' : 'taxiOut'); this.stopWhereDue(p); }
    if (stopped && d.stopAt < d.path.length - 2) {
      const atHold = d.nodes.some((n) => n.id.startsWith('H:') && Math.abs(n.s - p.type.nose - 2 - d.stopAt) < 1);
      this.waitFor(p, true, atHold ? `${p.id}, holding short, ready to cross` : `${p.id}, waiting for taxi to gate ${p.stand}`, 45);
    }
    if (d.path.length - d.s < 0.4 && p.v === 0) {
      p.hustle = false;
      for (const b of [...p.held]) if (b !== `s:${p.stand}`) { this.blocks.release(b, p.id); p.held.delete(b); }
      this.enter(p, 'parked');
      const late = this.time - p.due;
      if (late < 240) this.stats.onTime++;
      this.note('gate', [p.id], `${p.id} at gate ${p.stand}`, late < 240 ? 40 : 15);
    }
  }
  private pastHold(p: Plane, connector: string): boolean {
    const n = p.drive!.nodes.find((m) => m.id === holdNode(connector));
    return !n || p.drive!.s - tailLength(p) > n.s - 24;
  }
  cross(p: Plane): void {
    const d = p.drive!, i = d.nodes.findIndex((n, k) => n.id.startsWith('H:') && n.s > d.s - 1 && d.nodes[k + 1]?.id.startsWith('H:'));
    p.crossTo = d.nodes[i + 1]!.id.slice(2); p.holdPosition = false;
    this.stopWhereDue(p);
    this.enter(p, 'crossing');
  }

  private standing(p: Plane): string | null { return inFront(p, this.planes, (q) => this.onRunway(q, lineOf(p.rwy))) ?? this.acrossFrom(p)?.id ?? null; }
  /** A takeoff on this runway towards the plane under way, or cleared and on it: its pilot may open up any second. */
  rollingAt(p: Plane, l: Line = lineOf(p.rwy)): Plane | undefined { const at = onLine(l, p.x, p.z)[0]; return this.planes.find((q) => q !== p && lineOf(q.rwy) === l && (q.phase === 'roll' || q.takeoff && (q.phase === 'lined' || committed(q))) && (at - onLine(l, q.x, q.z)[0]) * direction(q.rwy) > -40); }
  private takeoff(p: Plane, tick: number): void {
    const d = p.drive!;
    if (p.phase === 'entering') {
      // whoever was told first goes first, and no pilot taxies into a plane that is already standing there
      const stop = (p.v * p.v) / 1.6, first = committed(p) ? bumps(p, this.planes, stop + 6) : holdFor(p, this.planes, this.goingOn.slice(0, this.goingOn.indexOf(p))) ?? this.rollingAt(p)?.id ?? null, ahead = p.takeoff ? this.standing(p) : null;
      if (first) d.stopAt = Math.min(d.stopAt, d.s + stop); else if (p.takeoff && !ahead) d.stopAt = d.path.length; else if (d.stopAt < p.lineupSpot || ahead) d.stopAt = Math.max(p.lineupSpot, Math.min(d.stopAt, d.s + stop));
      if (tick % 4 === 0) reserve(p, { blocks: this.blocks, claims: this.claims, kept: () => undefined });
      d.clearTo = Infinity; p.blockedBy = first ?? ahead;
      roll(p, STEP, { quick: p.hustle, accel: p.hustle ? 1.1 : 0.85, takes: 1.4 });
      p.flaps = Math.min(0.4, p.flaps + STEP * 0.1);
      const straight = Math.abs(wrap(p.h - heading(p.rwy))) < 0.05 && Math.abs(this.across(p)) < 2;
      if (p.takeoff && straight && !ahead) { this.beginRoll(p); return; }
      if (!first && (!p.takeoff || ahead) && p.lineupSpot - d.s < 0.5 && p.v === 0) { this.enter(p, 'lined'); p.delay = p.hustle ? 0.5 : 3; }
      return;
    }
    if (p.phase === 'lined') {
      this.waitFor(p, true, `${p.id}, holding position, ready`, 50);
      if (!p.takeoff) return;
      p.delay -= STEP; p.blockedBy = this.standing(p);
      if (p.delay <= 0 && !p.blockedBy) this.beginRoll(p);
      return;
    }
    for (const b of [...p.held]) { this.blocks.release(b, p.id); p.held.delete(b); }
    const air = p.v + this.headwind;
    p.power = spool(p.power, p.hustle ? 1 : TAKEOFF_POWER, STEP);
    p.pull = Math.max(0, rolling(p.type, p.mass, air, p.power)); p.v += p.pull * STEP;
    d.s += p.v * STEP;
    follow(p, p.v * STEP);
    const dir = heading(p.rwy);
    if (Math.abs(wrap(p.h - dir)) < 0.02) { p.h = wrap(p.h + wrap(dir - p.h) * STEP); this.centre(p, STEP); }
    if (air >= p.type.rotate) { p.nodding = (p.nodding ?? 0) + (0.058 - (p.nodding ?? 0)) * STEP * 2.5; p.pitch += p.nodding * STEP; }
    if (p.pitch > 0.11) { this.enter(p, 'climb'); p.alt = 0.05; p.climb = 0.01; this.departed(p); }
  }

  private beginRoll(p: Plane): void {
    p.drive!.stopAt = Infinity;
    this.enter(p, 'roll');
    const l = lineOf(p.rwy), by = this.flow.leave?.[p.rwy]; if (by) p.leave = this.random.pick(by);
    for (const last of this.rolls(p)) {
      const q = last.plane, gap = Math.hypot(q.x - p.x, q.z - p.z), ago = this.time - last.at;
      if (lineOf(q.rwy) === l && this.planes.includes(q) && gap < RUNWAY_GAP) this.warn('conflict', [q.id, p.id], `${p.id} rolled too close behind ${q.id}`, -80);
      const need = wakeSeconds(q.type.wake, p.type.wake);
      if (need && ago < need - 2) this.warn('wake', [q.id, p.id], `${p.id} rolled into the wake of ${q.id}`, -90);
    }
    this.departures.set(l, { plane: p, at: this.time });
    if (this.scenario.curfew !== null && this.clock > this.scenario.curfew) this.note('curfew', [p.id], `${p.id} left after the curfew`, -150);
  }

  private departed(p: Plane): void {
    this.stats.departed++;
    const late = this.time - p.due;
    if (late < 660) this.stats.onTime++;
    this.note('departed', [p.id], `${p.id} away`, late < 660 ? 100 : 60);
    // reward fitting it in just ahead of the next arrival, safely
    const next = this.planes.filter((q) => q.phase === 'final').map((q) => (q.air!.threshold - q.air!.s) / Math.max(q.v, 40)).sort((a, b) => a - b)[0];
    if (next !== undefined && next > 20 && next < 45) { this.note('gap', [p.id], `Tight gap: ${Math.round(next)} s to spare`, 50); this.stats.bestGap = Math.min(this.stats.bestGap, next); }
  }

  private leaveScene(): void {
    for (const p of [...this.planes].reverse()) {
      if (p.phase === 'parked') this.traffic.turnedAround(p);
      else if (p.phase === 'climb' && Math.hypot(p.x - RUNWAY.length / 2, p.z) > 15000) { this.track(p, false); this.atHold.delete(p.id); this.planes.splice(this.planes.indexOf(p), 1); }
    }
  }

  private scoreLanding(p: Plane): void {
    this.note('landed', [p.id], `${p.id} landed`, 100);
    const close = tooCloseBehind(this, p); if (close) this.warn('conflict', [p.id, close.plane.id], `${p.id} landed ${Math.round(close.metres / 0.3048 / 100) * 100} ft behind ${close.plane.id}`, -80);
  }
}
