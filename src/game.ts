// One shift being played: the world, what is selected, the speed, and the player's commands.
import { CODE } from './sim/airport.ts';
import { commandsFor, give, type CommandId, type Reply } from './commands/commands.ts';
import { Assistant, type Help } from './sim/assistant.ts';
import { Autopilot } from './sim/autopilot.ts';
import type { Plane } from './sim/plane.ts';
import type { Scenario } from './sim/scenario.ts';
import { type Menu, freshMenu, openMenu, point, takeWay, toTab } from './menu.ts';
import { Recorder } from './replay.ts';
import { Eased } from './eased.ts';
import { STEP, World } from './sim/world.ts';

const HANDOVER = CODE === 'ksan' ? 200 : 420; // seconds; the taxi ways at the others are long
const SPEEDS = [1, 2, 4] as const;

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
    if (c.opens) { this.menu = this.menu?.kind === c.opens ? null : openMenu(c.opens, this.world, p); return; }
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

  private refreshed = 0;
  private refreshMenu(): void {
    const p = this.plane, m = this.menu!;
    if (!p || !commandsFor(this.world, p).some((c) => c.opens === m.kind)) { this.menu = null; return; }
    if (this.world.time - this.refreshed < 0.5) return;
    this.refreshed = this.world.time; this.menu = freshMenu(m, this.world, p);
  }
  /** Another place to go to: the next one, or the one named. */
  tab(to: string | 1 | -1): void {
    const m = this.menu, p = this.plane; if (!m || !p || m.tabs.length < 2) return;
    const i = m.tabs.findIndex((t) => t.to === m.tab); this.menu = toTab(m, this.world, p, typeof to === 'string' ? to : m.tabs[(i + to + m.tabs.length) % m.tabs.length]!.to);
  }
  /** A taxiway under the pointer while a way is being chosen, or none. */
  point(edge: number | null): void {
    const m = this.menu, p = this.plane; if (!m || !p || m.kind !== 'routes' || (m.hover?.edge ?? null) === edge) return;
    this.menu = { ...m, hover: edge === null ? null : point(this.world, p, m, edge) };
  }
  /** Forgets the taxiways pointed at. */
  startOver(): void { const m = this.menu, p = this.plane; if (m && p) this.menu = toTab({ ...m, by: [] }, this.world, p, m.tab); }
  /** Goes by this taxiway: the way is shown and waits to be given. */
  by(edge: number): void {
    const m = this.menu, p = this.plane; if (!m || !p || m.kind !== 'routes') return;
    const taken = takeWay(m, this.world, p, edge); if (taken) { this.menu = taken; this.lastReply = null; } else this.lastReply = { reply: { ok: false, text: 'No way through there without turning back' }, at: performance.now() };
  }
}
