// The life of the ramp: crews and vehicles that gather round a plane at its gate and leave before it does,
// the tug that pushes it, equipment waiting by the wall, and baggage trains on the service road.
import { Group } from 'three';
import { STANDS } from '../sim/network.ts';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { SERVICE_ROADS } from './apron.ts';
import { Contacts } from './contact.ts';
import { STORED } from './stored.ts';
import { airsideBus, beltLoader, cateringTruck, fuelTruck } from './vehicles/airfieldModels.ts';
import { Set3, tint } from './vehicles/fleet.ts';
import { bagTractor, cart, chock, cone, container, powerUnit, pushTug, towbar, worker } from './vehicles/ramp.ts';

const MAKE = {
  tug: pushTug, belt: () => beltLoader().body, tractor: bagTractor, full: () => cart(1), mixed: () => cart(4), empty: () => cart(0), box: container, fuel: () => fuelTruck().body, food: () => cateringTruck().body, bus: () => airsideBus().body,
  power: powerUnit, bar: towbar, cone, chock, stand: () => worker(0), walk: () => worker(0, 0.16), signal: () => worker(1),
};
type Kind = keyof typeof MAKE;
const ROUND: ReadonlySet<Kind> = new Set<Kind>(['cone', 'stand', 'walk', 'signal']);
const MOST: Partial<Record<Kind, number>> = { cone: 420, stand: 200, walk: 160, full: 160, mixed: 160, empty: 160, chock: 60, box: 90 };
const VEST = [tint(0xc6e02a), tint(0xe8641c), tint(0xd8e63a)] as const, FLEETS = [tint(0xdcdad2), tint(0x2b4c9b), tint(0xd6a90f), tint(0x8d9094)] as const;
const ease = (k: number) => k * k * (3 - 2 * k);
/** A steady number from a name, so each gate keeps its own habits. */
const seedOf = (id: string): number => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973; return h; };

export class Service {
  readonly group = new Group();
  private readonly under = new Contacts(1600);
  private readonly sets = Object.fromEntries((Object.keys(MAKE) as Kind[]).map((k) => [k, new Set3(MAKE[k](), MOST[k] ?? 50).over(this.under, k === 'cone' || k === 'chock' ? 0.12 : 0.35, ROUND.has(k) ? 0 : 1)])) as Record<Kind, Set3>;
  private readonly here = new Map<string, number>(); private time = 0;
  constructor() { for (const s of Object.values(this.sets)) this.group.add(s.mesh); this.group.add(this.under.mesh); }

  update(world: World, dt: number, drawn: (type: string) => boolean): void {
    this.time += dt; this.under.clear(); for (const s of Object.values(this.sets)) s.clear();
    const live = new Set(world.planes.map((p) => p.id)); for (const id of this.here.keys()) if (!live.has(id)) this.here.delete(id);
    const taken = new Set<string>();
    for (const p of [...world.planes, ...STORED]) if (p.alt < 0.5 && drawn(p.type.id)) this.belly(p);
    for (const p of world.planes) { if (p.phase === 'gate' || p.phase === 'parked' || p.phase === 'push') taken.add(p.stand); this.round(world, p, dt); }
    for (const s of Object.values(STANDS)) this.waiting(s.id, taken.has(s.id));
    for (const [a, b] of SERVICE_ROADS) this.trains(a, b);
    for (const s of Object.values(this.sets)) s.done();
    this.under.done();
  }
  /** Under a plane: broad and faint below the body, darker between the main wheels. */
  private belly(p: Plane): void {
    const c = Math.cos(p.h), s = Math.sin(p.h), L = p.type.length, at = (f: number, along: number, across: number, dark: number) => this.under.put(p.x + c * f, p.z + s * f, p.h, along, across, dark, 0);
    at(-L * 0.38, L * 0.56, L * 0.13, 0.5); at(-L * 0.4, L * 0.14, L * 0.24, 0.4);
    const w = p.type.wheelbase, r = Math.min(4.4, 2 + L * 0.045); at(0, 1.5, 1.2, 0.8); for (const side of [-1, 1]) this.under.put(p.x - c * w - s * r * side, p.z - s * w + c * r * side, p.h, 2.4, 1.9, 0.8, 0.35); // and under each set of wheels
  }
  private round(world: World, p: Plane, dt: number): void {
    const c = Math.cos(p.h), s = Math.sin(p.h), S = this.sets, id = seedOf(p.id), len = p.type.length, half = p.type.span / 2, airliner = p.type.jetway;
    /** f ahead of the nose wheel, r to the right of it. */
    const put = (kind: Kind, f: number, r: number, turn = 0, colour?: readonly number[]) => S[kind].put(p.x + c * f - s * r, p.z + s * f + c * r, p.h + turn, colour);
    if (p.phase === 'push') { put('tug', 3.1, 0); put('walk', 2, half * 0.55, Math.PI, VEST[1]); return; }
    if (p.phase === 'taxiIn' || p.phase === 'ready') return;
    if (p.phase !== 'gate' && p.phase !== 'parked') return;
    const left = p.phase === 'gate' && p.due < 1e8 ? p.due - world.time : 1e9, stands = p.phase === 'gate' ? left > 6 : world.time - p.since > 14;
    const k = Math.min(1, Math.max(0, (this.here.get(p.id) ?? (p.born < 5 ? 1 : 0)) + (stands ? dt / 26 : -dt / 12))); this.here.set(p.id, k);
    if (p.phase === 'gate' && left < 60) { put('tug', 3.1 + Math.max(0, left - 22) * 0.45, 0); if (left < 20) put('signal', 11, 1.5, Math.PI, VEST[1]); else put('stand', 6, 3, Math.PI, VEST[0]); }
    if (p.phase === 'parked' && world.time - p.since < 20) put('stand', 7, 1, Math.PI, VEST[1]);
    if (!k || !airliner) return;
    this.crew(put, k, id, len, half);
  }
  private crew(put: (k: Kind, f: number, r: number, t?: number, c?: readonly number[]) => void, k: number, id: number, len: number, half: number): void {
    const t = this.time, away = (from: number, to: number) => (1 - ease(Math.min(1, Math.max(0, (k - from) / (to - from))))) * 38, fleet = FLEETS[id % FLEETS.length]!, half2 = Math.PI / 2, bob = (n: number, speed: number) => { const q = (t * speed + n) % 2; return q < 1 ? q : 2 - q; };
    // cones and chocks first
    if (k > 0.06) { put('chock', 0, 0); for (const [f, r] of [[5, 0], [-len * 0.42, half + 1], [-len * 0.42, -half - 1], [-len * 0.3, half * 0.42], [-len * 0.3, -half * 0.42], [-len * 0.9, 1.5], [-len * 0.9, -1.5]] as const) put('cone', f, r); }
    if (k > 0.1) put('power', 2.5, 4.6, half2);
    // belt loaders at both holds, each with its cart train alongside and people moving bags
    const holds = [[-len * 0.15, 0.2], [-len * 0.6, 0.3]] as const;
    // no two turnarounds are at the same point: some are nearly done, with one hold shut and the trucks gone
    const quiet = id % 5 < 2;
    holds.forEach(([f, start], h) => {
      if (quiet && h === 0) return;
      const gone = away(start, start + 0.45); put('belt', f, 6.3 + gone, half2, fleet);
      if (h === 0 && id % 3 === 0) return;
      const r = 11.4 + gone * 1.3, dir = h ? 0 : Math.PI, q = h ? 1 : -1, line = h ? Math.min(f, -len * 0.15 - 19.3) : f - 1.3; put('tractor', line + q * 7.2, r, dir, fleet);
      for (let i = 0; i < 3; i++) put(i === 2 && id % 2 ? 'mixed' : i ? 'full' : 'mixed', line + q * (3.6 - i * 3.75), r, dir, fleet);
      if (gone > 1) return;
      put('stand', f + 1.1, 9.6, half2 + 0.4 * Math.sin(t * 0.9 + id), VEST[id % 3]); put('walk', f - 1.2, 8.8 + bob(id * 0.37 + h, 0.35) * 1.4, bob(id + h, 0.35) > 0.5 ? half2 : -half2, VEST[(id + 1) % 3]);
    });
    // fuel goes in under the left wing, clear of the carts on the right; the truck drives up from behind
    if (id % 4 && !quiet) put('fuel', -len * 0.33 + 2 - away(0.35, 0.9), -half * 0.62, 0, FLEETS[0]);
    if (id % 4 && !quiet && k > 0.92) put('stand', -len * 0.33 - 3.4, -half * 0.62 + 1.9, 0.6, VEST[0]);
    if (id % 7 < 4) put('food', 0.8 - (len > 45 ? 3 : 0), 7.2 + away(0.45, 1), -half2, FLEETS[0]);
    // someone walks round the plane
    const w = ((t * 0.9 + id * 13) % (len * 2)) , out = w < len, f = out ? 3 - w : 3 - (2 * len - w); if (k > 0.5) put('walk', f, out ? -4.2 : -5.4, out ? Math.PI : 0, VEST[2]);
  }
  /** Kit left near the wall beside each stand. */
  private waiting(stand: string, busy: boolean): void {
    const s = STANDS[stand]!; if (s.area !== 'T1' && s.area !== 'T2') return;
    const n = seedOf(stand), c = Math.cos(s.heading), z = Math.sin(s.heading), S = this.sets, first = s.area === 'T1', colour = FLEETS[n % 4]!;
    const put = (kind: Kind, f: number, r: number, turn = 0, tone?: readonly number[]) => S[kind].put(s.stop[0] + c * f - z * r, s.stop[1] + z * f + c * r, s.heading + turn, tone);
    const f = first ? 17.6 : 2, r = first ? 9 : 13.5, side = Math.PI / 2;
    for (let i = 0; i < 3 + (n % 3); i++) put(n % 5 === 0 ? 'box' : (n + i) % 3 ? 'empty' : 'mixed', first ? f : f - i * 3.75, first ? r + i * 3.75 : r, first ? -side : Math.PI, colour);
    if (n % 2) put('tractor', first ? f - 0.2 : f + 4.2, first ? r - 4.6 : r, first ? -side : 0, colour);
    if (n % 3 === 0) put('bar', first ? 15.6 : -9, first ? 4 : 13.5, side); if (n % 3 === 1) put('power', first ? 18 : 5, first ? 4.5 : 16.5, 0);
    if (!busy) { for (const q of [-1, 1]) put('cone', 5.5, q * 2.2); if (n % 4 === 1) put('stand', 6 + (first ? 9.5 : 0), 2, Math.sin(this.time * 0.2 + n) + Math.PI, VEST[n % 3]); }
  }
  private trains(a: readonly [number, number], b: readonly [number, number]): void {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, S = this.sets;
    for (let i = 0; i < 7; i++) {
      const way = i % 2 ? 1 : -1, d = (this.time * (5.2 + (i % 3) * 0.7) + i * 97) % L, at = (q: number) => { const e = way > 0 ? q : L - q; return [a[0] + dx * e - dz * way * 1.6, a[1] + dz * e + dx * way * 1.6] as const; }, h = Math.atan2(dz * way, dx * way);
      const [x, z] = at(d); if (i === 3) { S.bus.put(x, z, h, tint(0xe8e6de)); continue; }
      S.tractor.put(x, z, h, FLEETS[i % 4]); for (let k = 0; k < 1 + (i % 4); k++) { const q = d - 3.6 - k * 3.75; if (q > 0) S[k % 2 ? 'full' : 'mixed'].put(...at(q), h, FLEETS[i % 4]); }
    }
  }
}
