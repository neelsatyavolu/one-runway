// Who flies and when: the flights of one real day at San Diego, in their real order, from the hour the shift starts.
// A shift runs the day faster than the clock; an open shift can also keep to the timetable. Cargo and private jets,
// which publish none, turn up now and then. By the timetable, made-up flights fill its quiet spells.
import { CODE, extras, timetable } from './airport.ts';
import { AIRLINES, type Area, type Line } from './airlines.ts';
import { type AircraftType, NM, typeOf, isHeavy } from './aircraft.ts';
import { LEFT, comeInAt, flown, waysOf } from './approach.ts';
import { reaches } from './exits.ts';
import { LINES, lineOf, onLine, type RunwayEnd, STANDS } from './network.ts';
import type { Plane } from './plane.ts';
import { clamp, lerp } from './geom.ts';
import { fitsBeside } from './beside.ts';
import { before, BRING, makesRoom, unseen } from './tow.ts';
import type { World } from './world.ts';

export { AIRLINES };
export const airline = (code: string): Line => AIRLINES.find((a) => a.code === code)!;

export interface Flight { id: string; paint: string; type: string; /** Seconds of the day: when it touches down, or leaves its gate. */ at: number; /** And when the timetable has it at the gate. */ gate: number; arrival: boolean; city: string; then: string; /** Made up. */ extra?: true }
type Row = [string, string, string, number, number, string, string, number?];
const flight = ([id, paint, type, at, arr, city, then, early = 0]: Row): Flight => ({ id, paint, type, at: ((at - early + 1440) % 1440) * 60, gate: at * 60, arrival: arr === 1, city, then });
export const FLIGHTS: readonly Flight[] = (timetable.flights as Row[]).map(flight);
/** Flights that are not real, for the hours when few are. They only fly by the timetable. */
export const EXTRAS: readonly Flight[] = (extras.flights as Row[]).map((r) => ({ ...flight(r), extra: true }));
const ALL = [...FLIGHTS, ...EXTRAS].sort((a, b) => a.at - b.at);
/** With this many real flights within eight minutes, the airport has enough to do. */
const BUSY = { ksan: 10, ksfo: 16, katl: 14 }[CODE];
const GATES = timetable.gates as Readonly<Record<string, readonly string[]>>;
/** Cargo and private flights, as a share of all. */
const UNLISTED = 0.05;
/** Their callsigns, a fixed set because each one is recorded. */
export const UNLISTED_IDS: Readonly<Record<string, readonly string[]>> = { EJA: [212, 238, 265, 317, 344, 382, 409, 436, 471, 505, 528, 563, 591, 624, 657, 689, 712, 745, 778, 803, 836, 861, 894, 927].map((n) => `EJA${n}`), FDX: [343, 804, 821, 732, 1422, 1408, 612, 957].map((n) => `FDX${n}`) };
const DAY = 86400;
/** With this share of heavies or more, a shift is about the long flights. */
const LONG_SHIFT = 0.35;
/** Long flights on their way out at once: they all want 28L, between the landings. */
const MOST_LONG = 3;
/** A flight this many seconds overdue is given up. */
const LATE = 900;
/** A made-up one much sooner: it was only there to fill a gap. */
const LATE_EXTRA = 240;
/** Arrivals held up by a busy hour still come, this much late at most. Nothing from before the shift does. */
const lateBy = (time: number): number => Math.min(3600, LATE + time);
/** Without the timetable a flight may come round again after this long, seconds. */
const AGAIN = 7200;
/** Without the timetable, no more planes than this are about to push back: the runway takes them no faster, and they would only fill the list. */
const SOON = 4;
/** Miles between arrivals as approach control hands them over, however close together the timetable has them. */
const SPACED = CODE === 'katl' ? 4 : 4.5;
/** And seconds between them on one of several runways: closer in Atlanta, where nobody leaves from it. */
const ALONE = CODE === 'katl' ? 108 : 128;
/** With more departures than this waiting for a runway, approach control leaves wider gaps for them. */
const FEW = 3;
/** Seconds between joining the approach and landing. */
const LEAD = 450;

/** The day's flights one way, from a time of day on and round to it again. */
export class Queue {
  private list: readonly Flight[]; private readonly arrivals: boolean; private readonly gone = new Map<Flight, number>();
  constructor(arrivals: boolean, from: number) { this.arrivals = arrivals; const all = ALL.filter((f) => f.arrival === arrivals); this.list = [...all.filter((f) => f.at >= from), ...all.filter((f) => f.at < from)]; }
  /** A saved shift gets the made-up flights there are now. */
  complete(): void { this.list = [...FLIGHTS, ...EXTRAS].filter((f) => f.arrival === this.arrivals); }
  /** The next one that fits, and takes it off the list. */
  take(time: number, clock: number | null, fits: (f: Flight) => boolean = () => true): Flight | null {
    const f = this.ahead(time, clock).find(fits) ?? null; if (f) this.gone.set(f, time); return f;
  }
  /** Those still to come. With a clock, from that time of day on, and back a day later; without one the list begins again when it has run out. */
  private ahead(time: number, clock: number | null): Flight[] {
    const left = this.list.filter((q) => time - (this.gone.get(q) ?? -Infinity) > 72000); if (clock === null) { const real = (q: Flight) => !q.extra, since = (q: Flight) => this.gone.get(q)!; return [...left.filter(real), ...this.list.filter((q) => real(q) && this.flown(q, time) && time - since(q) > AGAIN).sort((a, b) => since(a) - since(b))]; }
    const late = this.arrivals ? lateBy(time) : LATE, wait = (f: Flight) => (((f.at - clock + late) % DAY) + DAY) % DAY; return left.sort((a, b) => wait(a) - wait(b));
  }
  /** All that fit, soonest first. */
  due(time: number, clock: number, fits: (f: Flight) => boolean): Flight[] { return this.ahead(time, clock).filter(fits); }
  /** Not flown after all, for now. */
  back(id: string): boolean { const f = this.list.find((q) => q.id === id); return !!f && this.gone.delete(f); }
  flown(f: Flight, time: number): boolean { return time - (this.gone.get(f) ?? -Infinity) <= 72000; }
  next(time: number, clock: number | null, fits: (f: Flight) => boolean = () => true): Flight | null { return this.ahead(time, clock).find(fits) ?? null; }
}

/** Gates of an airline's kind left empty at the start. */
const KEPT_FREE = 6;
/** And while planes are towed about. */
const SPARE = 2;
/** Unless their flight leaves this soon, seconds. */
const HURRY = 1500;
/** Planes boarding or unloading before the same gate sends one out again. */
const TURNAROUND = 420;
/** Seconds before the curfew when the last plane leaves its gate. */
const LAST_OUT = 240;
export const tooLate = (w: World): boolean => w.scenario.curfew !== null && w.clock > w.scenario.curfew - LAST_OUT;

const asked = new WeakMap<Traffic, { at: number; known: Map<string, boolean> }>();
/** The gates of an area wide enough for a plane of this type, taken or not. */
const rooms = new Map<string, readonly (typeof STANDS)[string][]>();
function roomFor(area: Area, type: AircraftType): readonly (typeof STANDS)[string][] {
  const key = `${area} ${type.span}`; let all = rooms.get(key);
  if (!all) { const areas = area.split('/'), { span } = type; rooms.set(key, all = Object.values(STANDS).filter((s) => areas.includes(s.area) && s.span >= span - 0.5 && (span > 70 || s.span < 70))); }
  return all;
}

/** Nobody joins this near a plane already up there, such as one on its way round again: metres. */
const ROOM = 5000;
/** Is there a way in for this flight now, to that runway or to any? */
type Comes = (q: { id: string; city?: string }, only?: RunwayEnd) => boolean;
/** And when the other one lands on the runway next to it. */
const BESIDE = 1500;
export class Traffic {
  private readonly world: World;
  private nextArrival = 20;
  private nextReady = 15;
  /** Two arrival runways side by side: the first of a pair is on its way, for this one the second is wanted. */
  private second: RunwayEnd | null = null;
  private names = new Set<string>();
  private readonly inbound: Queue; private readonly outbound: Queue; private readonly onward = new Map<string, string>(); private readonly times = new Map<string, number>();
  /** Set while the runway is being turned round. */
  paused = false;

  private early = 60;
  /** After a runway change: the next few arrivals are already close. */
  hurry(): void { this.nextArrival = this.world.time; this.early = this.world.time + 60; }

  constructor(world: World) {
    this.world = world;
    const { random, scenario } = world;
    this.inbound = new Queue(true, scenario.start + LEAD);
    // the last departures of the day are late ones: the evening's, still at their gates
    this.outbound = new Queue(false, scenario.curfew !== null ? scenario.start - 100 * 60 : scenario.start);
    for (let i = 0; i < scenario.parked; i++) {
      const p = this.make(false);
      if (!p) break;
      world.addAtGate(p);
      p.due = 1e9; // released one by one
    }
    if (scenario.parked) random.aside(() => this.rest());
    this.nextArrival = random.between(5, 25);
  }

  /** Planes that stand at their gates for hours yet, or for the night. Gates stay free for those on their way in. */
  private rest(): void {
    const { world } = this, now = world.scenario.start, later = (at: number) => (((at - now) % DAY) + DAY) % DAY;
    const fits = (q: Flight) => { const wait = later(q.at); return wait > 2400 && wait < 10 * 3600 && !this.comes(q) && !world.plane(q.id) && this.free(airline(q.paint).area, typeOf(q.type)).length > (typeOf(q.type).wake === 'super' ? 0 : KEPT_FREE); };
    for (let f = this.outbound.take(world.time, null, fits); f; f = this.outbound.take(world.time, null, fits)) {
      this.park(f, this.standFor(f.paint, airline(f.paint).area, typeOf(f.type))!);
    }
  }

  /** A plane that lands between the start of the shift and this departure cannot be at its gate at the start. */
  private comes(q: Flight): boolean { const later = (at: number) => (((at - this.world.scenario.start) % DAY) + DAY) % DAY; return before(q.id).some((f) => later(f.at) < later(q.at)); }

  private get progress(): number { return Math.min(1, this.world.time / (Math.min(this.world.scenario.minutes, 40) * 60)); }

  /** Seconds from now to a time of day, half a day back or ahead. */
  private until(at: number): number { return (((at - this.real! + DAY / 2) % DAY) + DAY) % DAY - DAY / 2; }
  /** Seconds until this plane leaves; one that has just come in and found no flight has all the time in the world. */
  private togo(p: Plane): number { const at = this.times.get(p.id); return p.phase === 'parked' ? (this.world.time - p.since > TURNAROUND ? Infinity : 0) : at === undefined ? 0 : this.until(at); }
  /** Is the plane for this departure still on its way in, or another of the same number? */
  private landing(id: string, besides = ''): boolean { return before(id).some((f) => f.id !== besides && (!!this.world.plane(f.id) || !this.inbound.flown(f, this.world.time) && this.until(f.at) > -3600 && this.until(f.at) < DAY / 2 - 3600)); }
  /** By the timetable: planes are towed to gates for flights that have none, and away from gates that landings need. */
  private tow(): void {
    const { world } = this;
    for (const f of this.inbound.due(world.time, world.clock + LEAD, (q) => this.until(q.at) < LEAD + 240 && !world.plane(q.id) && !this.free(airline(q.paint).area, typeOf(q.type)).length).slice(0, 2)) {
      const p = makesRoom(world.planes, f, (q) => this.togo(q)); if (!p || p.phase === 'gate' && !this.outbound.back(p.id)) continue;
      this.take(p);
    }
    // one with nowhere to go gives up its number to the flight that leaves under it
    for (const p of [...world.planes]) if (this.togo(p) === Infinity && unseen(p.stand) && this.outbound.next(world.time, this.real, (f) => f.id === p.id && this.until(f.at) > 0 && this.until(f.at) < HURRY)) this.take(p);
    for (let n = 0; n < 3; n++) {
      let stand: string | null = null;
      const f = this.outbound.take(world.time, this.real, (q) => {
        const wait = this.until(q.at), { area } = airline(q.paint), type = typeOf(q.type); if (wait > BRING[0] || wait < BRING[1] || world.plane(q.id) || this.landing(q.id)) return false;
        stand = this.free(area, type).length > (type.wake === 'super' || wait < HURRY ? 0 : SPARE) ? this.standFor(q.paint, area, type, unseen) : null; return stand !== null;
      });
      if (!f || !stand) return;
      this.park(f, stand); this.nextReady = Math.min(this.nextReady, world.time + (this.gap(false) ?? Infinity));
    }
  }
  private take(p: Plane): void { const { world } = this; world.blocks.releaseAll(p.id); world.planes.splice(world.planes.indexOf(p), 1); this.times.delete(p.id); }
  private park(f: Flight, stand: string): void {
    const { world } = this, p = world.newPlane(f.id, f.paint, f.type, false, stand, world.time);
    p.city = f.city; p.rwy = world.mustUse(p) ?? p.rwy; this.times.set(f.id, f.at); world.addAtGate(p); p.due = 1e9;
  }

  step(tick: number): void {
    if (tick % 10) return;
    if (tick % 600 === 0 && this.real !== null && !this.paused) this.tow();
    const { world } = this, { scenario, random } = world;
    if (world.time >= this.nextReady) {
      // nobody starts out who could not be away before the curfew
      const waiting = tooLate(world) ? [] : world.planes.filter((p) => p.phase === 'gate' && p.due > 1e8);
      waiting.sort((p, q) => this.after(p) - this.after(q)); // in the order of the timetable, but a shift about long flights brings theirs forward: it is a long way out to 28L
      const far = this.real === null && scenario.heavies >= LONG_SHIFT && (world.time < 100 || random.chance(scenario.heavies)) && world.planes.filter((p) => ['push', 'ready', 'taxiOut', 'crossing', 'holding'].includes(p.phase) && world.mustUse(p)).length < MOST_LONG ? waiting.find((p) => world.mustUse(p)) : undefined, first = far ?? waiting[0];
      // by the timetable nobody leaves before their time
      if (first && this.real !== null && this.waiting > FEW && EXTRAS.some((f) => f.id === first.id)) this.times.set(first.id, world.clock + 300); // a line has formed after all: the made-up one lets the real ones go
      else if (first && (this.real === null ? world.planes.filter((p) => p.phase === 'gate' && p.due < 1e8).length < SOON : this.gap(false)! <= 40)) first.due = world.time;
      const [a, b] = scenario.departures;
      this.nextReady = world.time + (this.gap(false) ?? lerp(a, b, this.progress) * random.between(0.65, 1.35) * (world.time < 120 ? 0.4 : 1));
    }
    if (world.time >= this.nextArrival && !this.paused) {
      const { arrive } = world.flow, pairs = arrive.length > 1, alone = !pairs && LINES.length > 1, /* on one of two in low cloud they keep further apart, and on a wet runway they are longer on it */ first = pairs ? random.pick(arrive) : arrive[0]!;
      const spaced = (end: RunwayEnd) => { const last = world.planes.filter((p) => p.air && p.rwy === end).map(flown).sort((a, b) => a - b)[0]; return last === undefined || last >= (this.real === null ? 2.6 : SPACED) * NM; };
      // the first ones start further in, so a shift does not open with an empty sky
      const left = world.time < this.early ? LEFT - 8200 : LEFT, ends = this.second ? [this.second].filter(spaced) : arrive.every(spaced) ? [first, ...arrive.filter((e) => e !== first)] : []; // both of a pair, or neither yet
      const ways = (q: { id: string; city?: string }, end: RunwayEnd) => waysOf(q.id, q.city, end, !pairs).filter((w) => { const a = comeInAt(end, w, left); return !world.planes.some((o) => o.alt > 100 && Math.hypot(o.x - a.x, o.z - a.z) < (o.arrival && pairs && o.rwy !== end ? BESIDE : ROOM)); });
      const p = ends.length ? this.make(true, this.second ? 420 : undefined, ends, (q, only) => ends.some((e) => (!only || e === only) && ways(q, e).length > 0)) : null, end = p ? ends.find((e) => reaches(p.stand, e) && ways(p, e).length > 0) : undefined;
      if (p && end) world.addArrival(p, random.pick(ways(p, end)), left, end);
      const [a, b] = scenario.arrivals;
      // on parallel runways they come in side by side, with a gap behind each pair for the departures that cross
      const other = pairs && !this.second && p ? arrive.find((e) => e !== end)! : null; if (p || this.second) this.second = other;
      this.nextArrival = world.time + (other ? random.between(2, 14) : p ? this.gap(true, (pairs ? 150 : alone ? ALONE : 105) * (1 + 0.2 * world.wet)) ?? lerp(a, b, this.progress) * (pairs ? 2 : 1) * random.between(0.62, 1.38) * (LINES.length > 1 ? 1 : this.room) : this.gap(true, 8) ?? 8);
    }
  }

  /** From here on by the timetable. */
  resume(): void { for (const p of this.world.planes) if (p.phase === 'gate' && p.due > 1e8 && !this.times.has(p.id)) this.times.set(p.id, this.world.clock); this.nextReady = this.world.time + (this.gap(false) ?? 60); this.nextArrival = this.world.time + (this.gap(true) ?? 60); }
  /** Seconds until the next plane moves or joins, by the timetable. */
  get quietFor(): number { return Math.min(this.nextReady, this.nextArrival) - this.world.time; }

  /** Seconds from the start of the shift, or in a real day from now, to a plane's own time. */
  private after(p: Plane): number { const at = this.times.get(p.id); return at === undefined ? 0 : (((at - (this.real ?? this.world.scenario.start) + DAY / 2) % DAY) + DAY) % DAY; }
  /** The time of day, when the timetable sets the pace. */
  private get real(): number | null { return this.world.scenario.asScheduled ? this.world.clock : null; }

  /** By the timetable, are there enough real flights around now? */
  private get busy(): boolean { return this.real !== null && FLIGHTS.filter((f) => Math.abs(this.until(f.at)) <= 480).length >= BUSY; }

  /** Departures on their way out, for each runway they leave from. */
  private get waiting(): number { const w = this.world; return w.planes.filter((p) => !p.arrival && ['ready', 'taxiOut', 'holding'].includes(p.phase)).length / new Set(w.flow.depart).size; }
  /** How much wider than usual approach control leaves the gaps, for the departures that wait. */
  private get room(): number { return 1 + clamp(this.waiting - FEW, 0, 6) * 0.12; }
  /** Keeping to the timetable: seconds until the next one is due. */
  private gap(arrival: boolean, least = arrival ? 105 : this.world.flow.depart.length > 1 ? 28 : 40): number | null {
    const w = this.world; if (!w.scenario.asScheduled) return null;
    if (arrival) least *= this.room;
    const p = arrival ? null : w.planes.filter((q) => q.phase === 'gate' && q.due > 1e8).sort((a, b) => this.after(a) - this.after(b))[0];
    const at = arrival ? this.inbound.next(w.time, w.clock + LEAD, (f) => !this.stranded(f))?.at : p && this.times.get(p.id); if (!arrival && p && at === undefined) return 40; // no flight of its own to wait for
    if (at === undefined || at === null) return 60;
    const wait = (((at - (arrival ? LEAD : 0) - w.clock + DAY / 2) % DAY) + DAY) % DAY - DAY / 2;
    return clamp(wait, least, DAY / 2);
  }

  private free(area: Area, type: AircraftType) { const used = new Set(this.world.planes.map((p) => p.stand)); return roomFor(area, type).filter((s) => !used.has(s.id) && fitsBeside(this.world, type, s.id)); } // the A380 gates wait for A380s
  /** Is there any such gate at all? Asked of one flight after another in the same moment, and answered once. */
  private anywhere(area: Area, type: AircraftType): boolean {
    let now = asked.get(this); if (now?.at !== this.world.time) asked.set(this, now = { at: this.world.time, known: new Map() });
    const key = `${area} ${type.id}`; let yes = now.known.get(key); if (yes === undefined) now.known.set(key, yes = this.free(area, type).length > 0); return yes;
  }
  /** Overdue, and still nowhere to park: not the one to wait for. */
  private stranded(f: Flight): boolean { return f.extra && this.until(f.at - LEAD) < -LATE_EXTRA || (((f.at - LEAD - this.real! + DAY / 2) % DAY) + DAY) % DAY < DAY / 2 && (!!this.world.plane(f.id) || !this.anywhere(airline(f.paint).area, typeOf(f.type))); }
  /** Nobody joins without a gate to go to, or by the timetable before their time. */
  private due(f: Flight, early = 60): boolean {
    if (this.real === null) return this.free(airline(f.paint).area, typeOf(f.type)).length > 0; // one without a gate waits its turn on the list
    const wait = (((f.at - LEAD - this.real + DAY / 2) % DAY) + DAY) % DAY - DAY / 2; return wait < early && wait > -(f.extra ? LATE_EXTRA : lateBy(this.world.time)) && this.free(airline(f.paint).area, typeOf(f.type)).length > 0;
  }
  private standFor(code: string, area: Area, type: AircraftType, fits: (stand: string) => boolean = () => true): string | null {
    const { world } = this, own = GATES[code] ?? [], free = this.free(area, type).filter((s) => fits(s.id)); if (!free.length) return null;
    const ours = free.filter((s) => own.includes(s.id)); if (ours.length) return world.random.pick(ours).id;
    // keep the big stands for big planes
    const least = Math.min(...free.map((s) => s.span));
    return world.random.pick(free.filter((s) => s.span < least + 3)).id;
  }

  make(arrival: boolean, early?: number, ends: readonly RunwayEnd[] = [], comes: Comes = () => true): Plane | null {
    const { world } = this, { random, scenario } = world;
    if (random.chance(UNLISTED) && !this.busy) { const p = this.unlisted(arrival, ends, comes); if (p) return p; }
    // a shift about heavies brings the day's big ones in together
    const big = scenario.heavies >= 0.2 && random.chance(scenario.heavies * 0.6), queue = arrival ? this.inbound : this.outbound;
    for (let tries = 0; tries < 14; tries++) {
      const f = queue.take(world.time, this.real === null ? null : this.real + (arrival ? LEAD : 0), (q) => !world.plane(q.id) && (arrival ? this.due(q, early) && comes(q) : this.real === null || this.until(q.at) > -LATE && this.until(q.at) < DAY / 2 - 1800 && !this.comes(q) && this.free(airline(q.paint).area, typeOf(q.type)).length > 0) && (!big || tries > 3 || isHeavy(typeOf(q.type).wake))); if (!f) return null;
      const stand = this.standFor(f.paint, airline(f.paint).area, typeOf(f.type)); if (!stand) continue;
      const p = world.newPlane(f.id, f.paint, f.type, arrival, stand, world.time + (arrival ? LEAD : 0));
      p.city = f.city; p.rwy = world.mustUse(p) ?? p.rwy; if (f.then) this.onward.set(f.id, f.then); if (!arrival) this.times.set(f.id, f.at);
      return p;
    }
    return null;
  }
  private unlisted(arrival: boolean, ends: readonly RunwayEnd[], comes: Comes): Plane | null {
    if (!airline('EJA')) return null;
    const { world } = this, line = airline(world.random.chance(0.7) ? 'EJA' : 'FDX'), type = world.random.weighted(line.types), stand = this.standFor(line.code, line.area, typeOf(type));
    if (!stand) return null;
    // they land on the runway next to their ramp
    const away = (e: RunwayEnd) => Math.abs(onLine(lineOf(e), ...STANDS[stand]!.stop)[1]); const near = [...world.flow.arrive].sort((a, b) => away(a) - away(b))[0]!; if (arrival && !ends.includes(near)) return null;
    const id = this.callsign(line.code); if (!id || arrival && !comes({ id }, near)) return null;
    const p = world.newPlane(id, line.code, type, arrival, stand, world.time + (arrival ? LEAD : 0));
    if (!arrival) this.times.set(p.id, world.clock + world.random.between(0, 5400)); // some time in the next hour and a half, in among the others
    return p;
  }

  /** A callsign of an airline that is not in use, least recently used first; none when all of them are about. */
  private callsign(code: string): string | undefined {
    const all = UNLISTED_IDS[code] ?? FLIGHTS.filter((f) => f.paint === code).map((f) => f.id), free = all.filter((id) => !this.world.plane(id));
    if (!free.length) return undefined;
    const fresh = free.filter((id) => !this.names.has(id)), id = this.world.random.pick(fresh.length ? fresh : free);
    if (!fresh.length) for (const n of free) this.names.delete(n);
    this.names.add(id); return id;
  }

  /** A parked arrival becomes a departure after its turnaround. False: it stays on the scene. */
  turnedAround(p: Plane): boolean {
    const { world } = this; if (world.time - p.since < TURNAROUND) return false;
    // by the timetable a plane without a flight in the next hours stays where it is: this morning's flights have left, and tomorrow's are not due yet
    if (this.real !== null && (Math.round(world.time * 20) % 200 || !this.flightFor(p, true))) return false;
    p.arrival = false; p.phase = 'gate'; p.since = this.world.time; p.due = 1e9; p.drive = null; p.air = null;
    p.id = this.rename(p);
    p.mass = p.type.takeoffMass * this.world.random.between(0.94, 1.03);
    p.cleared = p.routed = p.exitChosen = p.takeoff = p.hustle = p.holdPosition = false;
    p.exit = p.crossTo = p.touchdown = null; p.waiting = 0; p.speedMode = 'normal';
    this.nextReady = Math.min(this.nextReady, this.world.time + (this.gap(false) ?? Infinity)); // it may be due out before everyone who was here
    return false;
  }
  /** The flight the same plane really left as, or the next of its airline and type that has no plane yet. */
  private flightFor(p: Plane, look = false): Flight | null {
    const { world, real, outbound } = this, then = this.onward.get(p.id), fits = (f: Flight) => (f.id === p.id || !world.plane(f.id)) && (real === null || this.until(f.at) > -LATE && this.until(f.at) < DAY / 2 - 1800);
    if (then && real !== null && this.landing(then, p.id)) return null; // its next number is still in the air on another plane
    const own = (q: Flight) => q.id === then && fits(q), like = (q: Flight) => q.paint === p.airline && q.type === p.type.id && fits(q) && (real === null || !this.landing(q.id));
    return look ? outbound.next(world.time, real, own) ?? outbound.next(world.time, real, like) : outbound.take(world.time, real, own) ?? outbound.take(world.time, real, like);
  }
  /** What it is called from now on. */
  private rename(p: Plane): string {
    const again = () => { const l = FLIGHTS.filter((f) => !f.arrival && f.paint === p.airline && f.type === p.type.id && !this.world.plane(f.id)); return l.length ? this.world.random.pick(l) : null; };
    const f = this.flightFor(p) ?? again();
    if (f) this.times.set(f.id, f.at); p.city = f?.city ?? ''; p.rwy = this.world.mustUse(p) ?? this.world.flow.depart[0]!;
    const id = f?.id ?? this.callsign(p.airline) ?? p.id, block = `s:${p.stand}`;
    this.world.blocks.release(block, p.id); this.world.blocks.take(block, id); // held under its new name
    this.world.chosenIn.delete(p.id);
    return id;
  }
}
/** Seconds until the front of the stream reaches the runway, for tests and the ribbon. */
export const timeToLand = (p: Plane): number => (p.air ? (p.air.threshold - p.air.s) / Math.max(40, p.v * 0.92) : 0);
