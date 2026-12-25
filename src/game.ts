// One shift being played: the world, what is selected, the speed, and the player's commands.
import { CODE } from './sim/airport.ts';
import { commandsFor, give, type CommandId, type Reply } from './commands/commands.ts';
import { Assistant, type Help } from './sim/assistant.ts';
import { Autopilot } from './sim/autopilot.ts';
import type { P2 } from './sim/geom.ts';
import { CONNECTORS, EDGES, called, readOut } from './sim/network.ts';
import type { Plane } from './sim/plane.ts';
import { type Choice, type Route, routePoints } from './sim/routes.ts';
import type { Scenario } from './sim/scenario.ts';
import { Recorder } from './replay.ts';
import { Eased } from './eased.ts';
import { STEP, World } from './sim/world.ts';

export type MenuKind = 'exits' | 'routes';
export interface MenuItem { id: string; title: string; detail: string; figure: string; blocked: string | null; route: Route | null; points: P2[] }
export interface Menu { kind: MenuKind; plane: string; items: MenuItem[]; on: number }

const HANDOVER = CODE === 'ksan' ? 200 : 420; // seconds; the taxi ways at the others are long
const SPEEDS = [1, 2, 4] as const;

/** The first way that is open, or the first of all when none is. */
const firstOpen = (items: readonly MenuItem[]): number => Math.max(0, items.findIndex((i) => !i.blocked));
export class Game {
  readonly world: World;
  readonly demo: Autopilot | null;
  readonly tape = new Recorder();
  selected: string | null = null;
  menu: Menu | null = null;
  paused = false;
  speed: number = 1;
  lastReply: { reply: Reply; at: number } | null = null;
  /** Time not yet simulated, less than a step. */
  private rest = 0; private readonly eased: Eased;
  /** The world as it is drawn, between two steps. */
  get seen(): World { return this.eased.world; }
  onReply: (r: Reply) => void = () => {};

  /** Who sees to the ground, when the player would rather not. */
  readonly assistant: Assistant;
  constructor(scenario: Scenario, demo = false, seed?: number, saved?: World, help: Help = 'off') {
    this.world = saved ?? ((demo || scenario.assist) && CODE === 'ksan' ? new World(scenario, seed) : Game.running(scenario, seed ?? scenario.seed));
    this.demo = demo ? new Autopilot(this.world) : null;
    this.assistant = new Assistant(this.world, demo ? 'off' : help);
    this.eased = new Eased(this.world); this.eased.show(1);
  }

  /** The last controller worked the first minutes, so the shift opens with planes on the move. */
  private static running(scenario: Scenario, seed: number): World {
    if (Game.waiting?.key === JSON.stringify([scenario, seed])) { const { world } = Game.waiting; Game.waiting = null; return world; }
    const work = Game.handover(scenario, seed); for (;;) { const next = work.next(); if (next.done) return next.value; }
  }
  private static *handover(scenario: Scenario, seed: number): Generator<void, World> {
    for (let k = 0; ; k++) {
      const w = new World(scenario, seed + k * 1009), before = new Autopilot(w); w.opened = HANDOVER;
      for (let i = 0; i < HANDOVER / STEP && !w.over; i++) { w.step(); before.step(); if (i % 10 === 9) yield; }
      if (w.over && k < 9) continue; // never hand over a wreck
      w.handOver(); return w;
    }
  }
  private static waiting: { key: string; world: World } | null = null;
  /** Plays those first minutes a little at a time while the page loads, for the shift that is sure to come first. */
  static async ahead(scenario: Scenario, seed: number): Promise<void> {
    if (CODE === 'ksan' && scenario.assist) return; // begins at once
    const work = Game.handover(scenario, seed);
    for (;;) {
      const until = performance.now() + 6; let next = work.next(); while (!next.done && performance.now() < until) next = work.next();
      if (next.done) { Game.waiting = { key: JSON.stringify([scenario, seed]), world: next.value }; return; }
      await new Promise((go) => { setTimeout(go); });
    }
  }
  /** Running ahead through hours in which nothing flies. */
  skipping = false;
  private skip(): void {
    const until = performance.now() + 10;
    while (this.skipping && performance.now() < until) for (let i = 0; i < 20; i++) { if (this.world.over || this.world.quiet < 20) { this.skipping = false; break; } this.world.step(); this.assistant.step(); this.tape.take(this.world); }
    this.eased.keep(); this.eased.show(1);
  }
  tick(dt: number): void {
    if (this.paused || this.world.over) return;
    if (this.skipping) { this.skip(); return; }
    this.rest += Math.min(dt, 0.1) * this.speed;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.eased.keep(); this.world.step();
      this.demo?.step(); this.assistant.step();
      if (!this.demo) this.tape.take(this.world);
    }
    this.eased.show(this.rest / STEP);
    if (this.selected && !this.world.plane(this.selected)) this.select(null);
    if (this.menu) this.refreshMenu();
  }

  get plane(): Plane | null { return (this.selected && this.world.plane(this.selected)) || null; }
  select(id: string | null): void { this.done = false; if (id !== this.selected) { this.selected = id; this.menu = null; this.lastReply = null; } }
  /** True once a card has closed because its order was given, not because the player let go of the plane: a camera that follows it goes on. */
  done = false;
  /** Puts the card away after something on it was chosen. */
  close(): void { this.select(null); this.done = true; }
  /** On the button: round and round. With the keys: up or down, stopping at the ends. */
  nextSpeed(by?: 1 | -1): void { const i = SPEEDS.indexOf(this.speed as 1); this.speed = SPEEDS[by ? Math.max(0, Math.min(SPEEDS.length - 1, i + by)) : (i + 1) % SPEEDS.length]!; }

  commands() { const p = this.plane; return p ? commandsFor(this.world, p) : []; }

  run(id: CommandId): void {
    const p = this.plane;
    const c = p && commandsFor(this.world, p).find((k) => k.id === id);
    if (!p || !c || this.paused || this.world.over) return;
    if (c.opens) { this.menu = this.menu?.kind === c.opens ? null : this.open(c.opens, p); return; }
    this.menu = null;
    this.answer(give(this.world, p, id));
  }
  choose(i: number): void {
    const p = this.plane, m = this.menu, item = m?.items[i];
    if (!p || !m || !item || this.paused || this.world.over) return;
    const r = give(this.world, p, m.kind === 'exits' ? 'exit' : 'taxi', item.id);
    if (r.ok) this.menu = null;
    this.answer(r);
  }
  private answer(reply: Reply): void { this.lastReply = { reply, at: performance.now() }; this.onReply(reply); if (reply.ok) this.close(); }

  private open(kind: MenuKind, p: Plane): Menu {
    const items = this.items(kind, p);
    return { kind, plane: p.id, items, on: firstOpen(items) };
  }
  private refreshed = 0;
  private refreshMenu(): void {
    const p = this.plane, m = this.menu!;
    if (!p || !commandsFor(this.world, p).some((c) => c.opens === m.kind)) { this.menu = null; return; }
    if (this.world.time - this.refreshed < 0.5) return;
    this.refreshed = this.world.time;
    const on = m.items[m.on]?.id;
    m.items = this.items(m.kind, p);
    const kept = m.items.findIndex((i) => i.id === on);
    m.on = kept < 0 ? firstOpen(m.items) : kept;
  }
  private items(kind: MenuKind, p: Plane): MenuItem[] {
    const w = this.world;
    if (kind === 'exits') return w.exits(p, p.hustle ? 2.8 : 2.4).slice(0, 7).map((e) => {
      const c = CONNECTORS[e.id]!, r = w.routeIn(p, e.id), path = c.exits[p.rwy]!.path;
      const by = w.blocks.blocker(`n:H:${e.id}`, p.id) ?? null;
      return {
        id: e.id, title: `Exit ${called(e.id)}`, detail: `${e.need > 1.9 ? 'Hard braking' : e.need > 1.2 ? 'Firm braking' : 'Easy braking'}${r?.crosses ? ', crosses the runway' : ''}${by ? `, ${by} is there` : ''}`,
        figure: `${Math.round((r?.length ?? 0) / 0.3048 / 100) / 10}k ft`, blocked: null, route: r, points: [...path, c.hold, ...(r ? routePoints(r).slice(1) : [])],
      };
    });
    const offered = w.taxiChoices(p), best = p.arrival ? null : w.suggested(p, offered), all = [...offered.filter((c) => c.target === best), ...offered.filter((c) => c.target !== best)];
    return all.map((c: Choice) => {
      // two ways to the same place are told apart by the longest taxiway only one of them uses
      const same = all.filter((o) => o !== c && o.label === c.label), long = (v: string) => c.route.legs.reduce((n, l) => n + (EDGES[l.edge]!.via === v ? EDGES[l.edge]!.length : 0), 0), own = c.route.via.filter((v) => same.length && same.every((o) => !o.route.via.includes(v))).sort((a, b) => long(b) - long(a))[0];
      const early = p.arrival && p.phase !== 'taxiIn';
      const over = c.route.via.filter((v) => v.startsWith('cross')).length;
      return {
        id: c.id, title: called(own ? `${c.label}, by ${own}` : c.label), detail: `${!p.arrival && w.mustUse(p) ? 'Heavy with fuel, needs the longest runway, ' : c.target === best ? `Enough runway for this ${p.type.icao}, ` : ''}${c.route.via.length ? `via ${readOut(c.route.via.filter((v) => !v.startsWith('cross')))}` : c.target === best ? 'straight in' : 'Straight in'}${c.route.crosses ? `, crosses ${over > 1 ? `${over} runways` : 'the runway'}` : ''}`,
        figure: `${Math.max(1, Math.round(c.route.length / 9 / 60))} min`, blocked: early ? null : w.routeBlocked(p, c.route), route: c.route, points: routePoints(c.route),
      };
    });
  }
}
