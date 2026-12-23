// Who flies: airlines, types and gates that suit San Diego, and when they turn up.
import { NM, typeOf } from './aircraft.ts';
import { flown, BASE } from './approach.ts';
import { STANDS, direction, RUNWAY } from './network.ts';
import type { Plane } from './plane.ts';
import { lerp } from './geom.ts';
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
  { code: 'WJA', call: 'WestJet', area: 'T2', share: 1, types: [['b38m', 1], ['b738', 1]] },
  { code: 'ACA', call: 'Air Canada', area: 'T2', share: 2, types: [['bcs3', 2], ['b38m', 1]] },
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
  /** Set while the runway is being turned round. */
  paused = false;

  private early = 60;
  /** After a runway change: the next few arrivals are already close. */
  hurry(): void { this.nextArrival = this.world.time; this.early = this.world.time + 60; }

  constructor(world: World) {
    this.world = world;
    const { random, scenario } = world;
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
      if (waiting.length) random.pick(waiting).due = world.time;
      const [a, b] = scenario.departures;
      this.nextReady = world.time + lerp(a, b, this.progress) * random.between(0.65, 1.35) * (world.time < 120 ? 0.4 : 1);
    }
    if (world.time >= this.nextArrival && !this.paused) {
      const last = world.planes.filter((p) => p.air).map(flown).sort((a, b) => a - b)[0];
      const p = last !== undefined && last < 2.6 * NM ? null : this.make(true);
      if (p) {
        if (random.chance(0.35)) this.side = this.side === 1 ? -1 : 1;
        // the first ones start further in, so a shift does not open with an empty sky
        const early = world.time < this.early ? BASE - 2500 : 3200;
        world.addArrival(p, this.side, early);
      }
      const [a, b] = scenario.arrivals;
      this.nextArrival = world.time + (p ? lerp(a, b, this.progress) * random.between(0.62, 1.38) : 8);
    }
  }

  private standFor(area: Area, span: number): string | null {
    const { world } = this;
    const used = new Set(world.planes.map((p) => p.stand));
    const free = Object.values(STANDS).filter((s) => s.area === area && s.span >= span - 0.5 && !used.has(s.id));
    if (!free.length) return null;
    // keep the big stands for big planes
    const least = Math.min(...free.map((s) => s.span));
    return world.random.pick(free.filter((s) => s.span < least + 3)).id;
  }

  make(arrival: boolean): Plane | null {
    const { world } = this, { random, scenario } = world;
    for (let tries = 0; tries < 12; tries++) {
      const line = random.weighted(AIRLINES.map((a) => [a, a.share * (a.heavy ? scenario.heavies * 5 : 1)] as const));
      const typeId = random.weighted(line.types);
      const stand = this.standFor(line.area, typeOf(typeId).span);
      if (!stand) continue;
      return world.newPlane(this.callsign(line.code), line.code, typeId, arrival, stand, world.time + (arrival ? 420 : 0));
    }
    return null;
  }

  private callsign(code: string): string {
    for (;;) {
      const id = `${code}${this.world.random.int(code === 'EJA' ? 200 : 101, code === 'SWA' || code === 'UAL' || code === 'DAL' ? 2899 : 989)}`;
      if (this.names.has(id) || this.world.plane(id)) continue;
      this.names.add(id);
      if (this.names.size > 400) this.names.delete(this.names.values().next().value!); // an endless shift must not run out of numbers
      return id;
    }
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
  private rename(p: Plane): string {
    const id = this.callsign(p.airline), block = `s:${p.stand}`;
    this.world.blocks.release(block, p.id); this.world.blocks.take(block, id);
    this.world.chosenIn.delete(p.id);
    return id;
  }
}
/** Seconds until the front of the stream reaches the runway, for tests and the ribbon. */
export const timeToLand = (p: Plane): number => (p.air ? (p.air.threshold - p.air.s) / Math.max(40, p.v * 0.92) : 0);
export const alongRunway = (world: World, p: Plane): number => (p.x - RUNWAY.thresholds[world.end]) * direction(world.end);
