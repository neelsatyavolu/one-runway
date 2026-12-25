// What pilots ask for on a real day, over and above a runway: a sick passenger, not much fuel left, a departure slot
// about to close, passengers with a tight connection. One at a time. Seeing to it earns extra; not managing costs
// nothing. Also the run of movements without a slip, and the tally of each hour in a shift that never ends.
import { LINES } from './network.ts';
import type { Plane } from './plane.ts';
import { Random } from './random.ts';
import type { GameEvent, World } from './world.ts';

export type Asked = 'medical' | 'fuel' | 'slot' | 'connection';
export interface Request { kind: Asked; plane: string; from: number; by: number }
/** For each: what it is called, what has to happen in time, and what that is worth. */
export const ASKED: Readonly<Record<Asked, { name: string; goal: string; points: number }>> = {
  medical: { name: 'Medical', goal: 'At the gate in', points: 150 },
  fuel: { name: 'Minimum fuel', goal: 'Down in', points: 80 },
  slot: { name: 'Departure slot', goal: 'Airborne in', points: 120 },
  connection: { name: 'Tight connections', goal: 'At the gate in', points: 80 },
};
/** Seconds from the runway to the gate that need some care, and from ready to airborne: whole minutes, as they are said. */
const BIG = LINES.length > 1, TAXI_IN = BIG ? 290 : 210, SLOTS = [8, 10];
export const MINUTES: Readonly<Record<number, string>> = { 8: 'eight', 10: 'ten' };
/** Seconds of quiet before the first request, and between one and the next. */
const FIRST = [60, 130] as const, AGAIN = [110, 230] as const;
/** A bonus for every so many movements without a slip: a little more each time, up to a point. */
const RUN = 5, RUN_STEP = 25, RUN_MOST = 50;
/** Metres a second on the way in, all in all; and metres from landing below which there is little left to arrange. */
const APPROACH_SPEED = 76, FAR = 7000;

export class Requests {
  now: Request | null = null; asked = 0; met = 0;
  /** Movements since the last slip, and the longest such run. */
  run = 0; longest = 0;
  hour = { from: -1, landed: 0, departed: 0 };
  /** What the next one will be, once a plane comes along that it suits. */
  private wish: Asked | null = null; private next = -1; private readonly had: string[] = []; private readonly random: Random;
  constructor(seed: number) { this.random = new Random(seed + 7919); }

  /** Once a second. Only for a player: a shift that is still being prepared has none, nor has a lesson. */
  step(w: World): void {
    if (!w.opened) return; this.hours(w);
    if ((w.scenario.assist || w.scenario.calm) && !w.scenario.extended) return;
    if (this.next < 0) this.next = w.time + this.random.between(...FIRST);
    if (this.now) { this.check(w, this.now); return; }
    if (w.time < this.next || w.turning !== null || w.scenario.minutes * 60 - (w.time - w.opened) < 300) return;
    const kind = this.wish ??= this.random.pick<Asked>(['medical', 'fuel', 'slot', 'slot', 'connection', 'connection']), p = w.planes.find((q) => !this.had.includes(q.id) && suits(kind, q));
    if (p) { this.wish = null; this.ask(w, kind, p); }
  }
  private ask(w: World, kind: Asked, p: Plane): void {
    const slot = this.random.pick(SLOTS), down = p.air ? (p.air.threshold - p.air.s) / APPROACH_SPEED : 0;
    const time = { medical: down + TAXI_IN, fuel: down + 35, slot: slot * 60, connection: TAXI_IN }[kind];
    this.now = { kind, plane: p.id, from: w.time, by: w.time + Math.round(time) }; this.asked++; this.had.push(p.id);
    w.say(p, `${p.id}, ${{ medical: 'we have a sick passenger, request priority', fuel: 'minimum fuel', slot: `our departure slot closes in ${MINUTES[slot]} minutes`, connection: 'passengers with tight connections, request the short way in' }[kind]}`);
    w.tell(p, `${p.id}, roger`);
  }
  private check(w: World, r: Request): void {
    const p = w.plane(r.plane), { name, points } = ASKED[r.kind];
    const done = !!p && (r.kind === 'fuel' ? ['rollout', 'taxiIn', 'crossing', 'parked'].includes(p.phase) : r.kind === 'slot' ? p.phase === 'climb' : p.phase === 'parked');
    if (done) { this.met++; w.note('request', [p.id], `${name}: ${p.id} looked after`, points); w.say(p, `${p.id}, thanks for the help`); }
    else if (p && w.time <= r.by && !(r.kind === 'fuel' && p.phase === 'goaround')) return;
    else w.note('request', [r.plane], `${name}: too late for ${r.plane}`, 0);
    this.now = null; this.next = w.time + this.random.between(...AGAIN);
  }
  /** Hears of everything that is scored; answers what a clean run has earned. */
  heard(e: GameEvent): { text: string; points: number } | null {
    if (e.kind === 'landed') this.hour.landed++; if (e.kind === 'departed') this.hour.departed++;
    if (e.points < 0 && e.kind !== 'late') { this.run = 0; return null; }
    if (e.kind !== 'landed' && e.kind !== 'departed') return null;
    this.longest = Math.max(this.longest, ++this.run);
    return this.run % RUN ? null : { text: `${this.run} movements without a slip`, points: Math.min(RUN_MOST, (this.run / RUN) * RUN_STEP) };
  }
  private hours(w: World): void {
    const now = Math.floor(w.clock / 3600), h = this.hour; if (now === h.from) return;
    if (h.from >= 0 && !Number.isFinite(w.scenario.minutes) && h.landed + h.departed) { const at = (n: number) => `${String(n % 24).padStart(2, '0')}:00`; w.note('hour', [], `${at(h.from)} to ${at(now)}: ${h.landed} landed, ${h.departed} away`, 0); }
    this.hour = { from: now, landed: 0, departed: 0 };
  }
}
/** Far enough from done that what the tower does makes a difference. */
function suits(kind: Asked, p: Plane): boolean {
  if (kind === 'medical' || kind === 'fuel') return p.phase === 'pattern' && !!p.air && p.air.threshold - p.air.s > FAR;
  if (kind === 'slot') return p.phase === 'ready' && p.delay < 0;
  return p.phase === 'rollout' && !p.routed;
}
