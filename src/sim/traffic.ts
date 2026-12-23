// Who flies and when: the flights of one real day at San Diego, in their real order, from the hour the shift starts.
// A shift runs the day faster than the clock; an open shift can also keep to the timetable. Cargo and private jets,
// which publish none, turn up now and then.
import timetable from '../../data/ksan/timetable.json' with { type: 'json' };
import { NM, typeOf } from './aircraft.ts';
import { flown, BASE } from './approach.ts';
import { STANDS, direction, RUNWAY } from './network.ts';
import type { Plane } from './plane.ts';
import { clamp, lerp } from './geom.ts';
import type { World } from './world.ts';

type Area = 'T1' | 'T2' | 'cargo' | 'ga';
interface Line { code: string; call: string; area: Area; share: number; heavy?: boolean; types: readonly (readonly [string, number])[] }

/** Paint codes and types all have a finished livery (checked by tests/assets.test.ts). */
export const AIRLINES: readonly Line[] = [
  { code: 'SWA', call: 'Southwest', area: 'T1', share: 34, types: [['b737', 5], ['b738', 4], ['b38m', 5]] },
  { code: 'JBU', call: 'JetBlue', area: 'T1', share: 4, types: [['a320', 2], ['a321', 3], ['a21n', 1]] },
  { code: 'FFT', call: 'Frontier', area: 'T1', share: 3, types: [['a20n', 3], ['a21n', 2]] },
  { code: 'MXY', call: 'Breeze', area: 'T1', share: 3, types: [['bcs3', 1]] },
  { code: 'SCX', call: 'Sun Country', area: 'T1', share: 1, types: [['b738', 1]] },
  { code: 'ASA', call: 'Alaska', area: 'T2', share: 14, types: [['b739', 4], ['b39m', 4], ['b738', 2], ['b38m', 1], ['e75l', 5]] },
  { code: 'UAL', call: 'United', area: 'T2', share: 11, types: [['a319', 2], ['a320', 3], ['b738', 3], ['b739', 4], ['b39m', 3], ['b752', 1], ['a21n', 1]] },
  { code: 'DAL', call: 'Delta', area: 'T2', share: 11, types: [['a321', 4], ['a21n', 3], ['b739', 2], ['bcs3', 2], ['b752', 2], ['a320', 1]] },
  { code: 'AAL', call: 'American', area: 'T2', share: 9, types: [['a321', 5], ['b738', 4], ['b38m', 2], ['a319', 1], ['a21n', 1]] },
  { code: 'WJA', call: 'WestJet', area: 'T1', share: 1, types: [['b38m', 1], ['b738', 1]] },
  { code: 'ACA', call: 'Air Canada', area: 'T1', share: 2, types: [['bcs3', 2], ['b38m', 1]] },
  { code: 'AMX', call: 'Aeromexico', area: 'T2', share: 1, types: [['b38m', 1]] },
  { code: 'HAL', call: 'Hawaiian', area: 'T2', share: 2, heavy: true, types: [['a332', 1]] },
  { code: 'BAW', call: 'Speedbird', area: 'T2', share: 2, heavy: true, types: [['b772', 1]] },
  { code: 'DLH', call: 'Lufthansa', area: 'T2', share: 2, heavy: true, types: [['a359', 1]] },
  { code: 'JAL', call: 'Japan Air', area: 'T2', share: 2, heavy: true, types: [['b788', 1]] },
  { code: 'KLM', call: 'KLM', area: 'T2', share: 1, heavy: true, types: [['b789', 1]] },
  { code: 'FDX', call: 'FedEx', area: 'cargo', share: 2, heavy: true, types: [['b763', 1]] },
  { code: 'EJA', call: 'ExecJet', area: 'ga', share: 3, types: [['c68a', 2], ['e55p', 1]] },
];
export const airline = (code: string): Line => AIRLINES.find((a) => a.code === code)!;

export interface Flight { id: string; paint: string; type: string; at: number; arrival: boolean; city: string; then: string }
export const FLIGHTS: readonly Flight[] = (timetable.flights as [string, string, string, number, number, string, string][]).map(([id, paint, type, at, arr, city, then]) => ({ id, paint, type, at: at * 60, arrival: arr === 1, city, then }));
const GATES = timetable.gates as Readonly<Record<string, readonly string[]>>;
/** Cargo and private flights, as a share of all. */
const UNLISTED = 0.05;
/** Their callsigns, a fixed set because each one is recorded. */
export const UNLISTED_IDS: Readonly<Record<string, readonly string[]>> = { EJA: [212, 238, 265, 317, 344, 382, 409, 436, 471, 505, 528, 563, 591, 624, 657, 689, 712, 745, 778, 803, 836, 861, 894, 927].map((n) => `EJA${n}`), FDX: [343, 804, 821, 732, 1422, 1408, 612, 957].map((n) => `FDX${n}`) };
const DAY = 86400;
/** A flight this many seconds overdue is given up. */
const LATE = 900;
/** Miles between arrivals as approach control hands them over, however close together the timetable has them. */
const SPACED = 4.5;
/** Seconds between joining the approach and landing. */
const LEAD = 420;

/** The day's flights one way, from a time of day on and round to it again. */
class Queue {
  private readonly list: readonly Flight[]; private readonly gone = new Map<Flight, number>();
  constructor(arrivals: boolean, from: number) { const all = FLIGHTS.filter((f) => f.arrival === arrivals); this.list = [...all.filter((f) => f.at >= from), ...all.filter((f) => f.at < from)]; }
  /** The next one that fits, and takes it off the list. */
  take(time: number, clock: number | null, fits: (f: Flight) => boolean = () => true): Flight | null {
    const f = this.ahead(time, clock).find(fits) ?? null; if (f) this.gone.set(f, time); return f;
  }
  /** Those still to come. With a clock, from that time of day on; either way they are back a day later. */
  private ahead(time: number, clock: number | null): Flight[] {
    const left = this.list.filter((q) => time - (this.gone.get(q) ?? -Infinity) > 72000); if (clock === null) return left;
    const wait = (f: Flight) => (((f.at - clock + LATE) % DAY) + DAY) % DAY; return left.sort((a, b) => wait(a) - wait(b));
  }
  next(time: number, clock: number | null): Flight | null { return this.ahead(time, clock)[0] ?? null; }
}

/** Planes boarding or unloading before the same gate sends one out again. */
const TURNAROUND = 420;
/** Seconds before the curfew when the last plane leaves its gate. */
const LAST_OUT = 240;
export const tooLate = (w: World): boolean => w.scenario.curfew !== null && w.clock > w.scenario.curfew - LAST_OUT;

export class Traffic {
  private readonly world: World;
  private nextArrival = 20;
  private nextReady = 15;
  private side: 1 | -1 = 1;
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
    this.nextArrival = random.between(5, 25);
  }

  private get progress(): number { return Math.min(1, this.world.time / (Math.min(this.world.scenario.minutes, 40) * 60)); }

  step(tick: number): void {
    if (tick % 10) return;
    const { world } = this, { scenario, random } = world;
    if (world.time >= this.nextReady) {
      // nobody starts out who could not be away before the curfew
      const waiting = tooLate(world) ? [] : world.planes.filter((p) => p.phase === 'gate' && p.due > 1e8);
      const first = waiting.sort((p, q) => this.after(p) - this.after(q))[0]; // in the order of the timetable
      // by the timetable nobody leaves before their time
      if (first && (this.real === null || this.gap(false)! <= 40)) first.due = world.time;
      const [a, b] = scenario.departures;
      this.nextReady = world.time + (this.gap(false) ?? lerp(a, b, this.progress) * random.between(0.65, 1.35) * (world.time < 120 ? 0.4 : 1));
    }
    if (world.time >= this.nextArrival && !this.paused) {
      const last = world.planes.filter((p) => p.air).map(flown).sort((a, b) => a - b)[0];
      const p = last !== undefined && last < (this.real === null ? 2.6 : SPACED) * NM ? null : this.make(true);
      if (p) {
        if (random.chance(0.35)) this.side = this.side === 1 ? -1 : 1;
        // the first ones start further in, so a shift does not open with an empty sky
        const early = world.time < this.early ? BASE - 2500 : 3200;
        world.addArrival(p, this.side, early);
      }
      const [a, b] = scenario.arrivals;
      this.nextArrival = world.time + (p ? this.gap(true) ?? lerp(a, b, this.progress) * random.between(0.62, 1.38) : this.gap(true, 8) ?? 8);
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

  /** Keeping to the timetable: seconds until the next one is due. */
  private gap(arrival: boolean, least = arrival ? 105 : 40): number | null {
    const w = this.world; if (!w.scenario.asScheduled) return null;
    const p = arrival ? null : w.planes.filter((q) => q.phase === 'gate' && q.due > 1e8).sort((a, b) => this.after(a) - this.after(b))[0];
    const at = arrival ? this.inbound.next(w.time, w.clock + LEAD)?.at : p && this.times.get(p.id); if (!arrival && p && at === undefined) return 40; // no flight of its own to wait for
    if (at === undefined || at === null) return 60;
    const wait = (((at - (arrival ? LEAD : 0) - w.clock + DAY / 2) % DAY) + DAY) % DAY - DAY / 2;
    return clamp(wait, least, DAY / 2);
  }

  private free(area: Area, span: number) { const used = new Set(this.world.planes.map((p) => p.stand)); return Object.values(STANDS).filter((s) => s.area === area && s.span >= span - 0.5 && !used.has(s.id)); }
  /** By the timetable, nobody joins before their time, or without a gate to go to. */
  private due(f: Flight): boolean {
    if (this.real === null) return true;
    const wait = (((f.at - LEAD - this.real + DAY / 2) % DAY) + DAY) % DAY - DAY / 2; return wait < 60 && this.free(airline(f.paint).area, typeOf(f.type).span).length > 0;
  }
  private standFor(code: string, area: Area, span: number): string | null {
    const { world } = this, own = GATES[code] ?? [], free = this.free(area, span); if (!free.length) return null;
    const ours = free.filter((s) => own.includes(s.id)); if (ours.length) return world.random.pick(ours).id;
    // keep the big stands for big planes
    const least = Math.min(...free.map((s) => s.span));
    return world.random.pick(free.filter((s) => s.span < least + 3)).id;
  }

  make(arrival: boolean): Plane | null {
    const { world } = this, { random, scenario } = world;
    if (random.chance(UNLISTED)) { const p = this.unlisted(arrival); if (p) return p; }
    // a shift about heavies brings the day's big ones in together
    const big = scenario.heavies >= 0.2 && random.chance(scenario.heavies * 0.6), queue = arrival ? this.inbound : this.outbound;
    for (let tries = 0; tries < 14; tries++) {
      const f = queue.take(world.time, this.real === null ? null : this.real + (arrival ? LEAD : 0), (q) => !world.plane(q.id) && (!arrival || this.due(q)) && (!big || tries > 3 || typeOf(q.type).wake === 'heavy')); if (!f) return null;
      const stand = this.standFor(f.paint, airline(f.paint).area, typeOf(f.type).span); if (!stand) continue;
      const p = world.newPlane(f.id, f.paint, f.type, arrival, stand, world.time + (arrival ? LEAD : 0));
      p.city = f.city; if (f.then) this.onward.set(f.id, f.then); if (!arrival) this.times.set(f.id, f.at);
      return p;
    }
    return null;
  }
  private unlisted(arrival: boolean): Plane | null {
    const { world } = this, line = airline(world.random.chance(0.7) ? 'EJA' : 'FDX'), type = world.random.weighted(line.types), stand = this.standFor(line.code, line.area, typeOf(type).span);
    if (!stand) return null;
    const p = world.newPlane(this.callsign(line.code), line.code, type, arrival, stand, world.time + (arrival ? LEAD : 0));
    if (!arrival) this.times.set(p.id, world.clock + world.random.between(0, 5400)); // some time in the next hour and a half, in among the others
    return p;
  }

  /** Any callsign of an airline that is not in use, least recently used first. */
  private callsign(code: string): string {
    const all = UNLISTED_IDS[code] ?? FLIGHTS.filter((f) => f.paint === code).map((f) => f.id), free = all.filter((id) => !this.world.plane(id));
    const fresh = free.filter((id) => !this.names.has(id)), id = this.world.random.pick(fresh.length ? fresh : free);
    if (!fresh.length) for (const n of free) this.names.delete(n);
    this.names.add(id); return id;
  }

  /** A parked arrival becomes a departure after its turnaround. False: it stays on the scene. */
  turnedAround(p: Plane): boolean {
    if (this.world.time - p.since < TURNAROUND) return false;
    p.arrival = false; p.phase = 'gate'; p.since = this.world.time; p.due = 1e9; p.drive = null; p.air = null;
    p.id = this.rename(p);
    p.mass = p.type.takeoffMass * this.world.random.between(0.94, 1.03);
    p.cleared = p.routed = p.exitChosen = p.takeoff = p.hustle = p.holdPosition = false;
    p.exit = p.crossTo = p.touchdown = null; p.waiting = 0; p.speedMode = 'normal';
    return false;
  }
  /** The flight the same plane really left as, or another of its airline and type. */
  private rename(p: Plane): string {
    const then = this.onward.get(p.id), free = (f: Flight) => f.id === p.id || !this.world.plane(f.id);
    const f = (then && this.outbound.take(this.world.time, this.real, (q) => q.id === then && free(q))) || this.outbound.take(this.world.time, this.real, (q) => q.paint === p.airline && q.type === p.type.id && free(q));
    if (f) this.times.set(f.id, f.at); p.city = f?.city ?? '';
    const id = f?.id ?? this.callsign(p.airline), block = `s:${p.stand}`;
    this.world.blocks.release(block, p.id); this.world.blocks.take(block, id);
    this.world.chosenIn.delete(p.id);
    return id;
  }
}
/** Seconds until the front of the stream reaches the runway, for tests and the ribbon. */
export const timeToLand = (p: Plane): number => (p.air ? (p.air.threshold - p.air.s) / Math.max(40, p.v * 0.92) : 0);
export const alongRunway = (world: World, p: Plane): number => (p.x - RUNWAY.thresholds[world.end]) * direction(world.end);
