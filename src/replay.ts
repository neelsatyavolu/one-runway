// Keeps a light record of the shift, and plays any part of it back through the same view.
import { STEP, type World } from './sim/world.ts';
import type { Phase, Plane } from './sim/plane.ts';
import type { Game } from './game.ts';
import { wrap } from './sim/geom.ts';

const EVERY = 0.5, KEEP = 3600 / EVERY; // the last hour
const NUMBERS = ['x', 'z', 'alt', 'h', 'pitch', 'roll', 'v', 'climb', 'gear', 'power', 'reverse', 'since', 'due'] as const;
interface Shot { at: number; sky: World['sky']; wet: number; planes: Map<string, { n: Float32Array; phase: Phase; plane: Plane; stand: string; arrival: boolean; touchdown: number | null }> }

export class Recorder {
  readonly shots: Shot[] = []; private next = 0;
  take(w: World): void {
    if (w.time + STEP / 2 < this.next && !w.over) return; this.next = w.time + EVERY;
    this.shots.push({ at: w.time, sky: w.sky, wet: w.wet, planes: new Map(w.planes.map((p) => [p.id, { n: Float32Array.from(NUMBERS, (k) => Math.min(1e7, p[k])), phase: p.phase, plane: p, stand: p.stand, arrival: p.arrival, touchdown: p.touchdown }])) });
    if (this.shots.length > KEEP) this.shots.shift();
  }
  get from(): number { return this.shots[0]?.at ?? 0; }
  get to(): number { return this.shots.at(-1)?.at ?? 0; }
}
/** Stands in for a Game while an old moment is on screen. */
export class Replay {
  at: number; speed = 1; paused = false; selected: string | null = null; readonly menu = null;
  readonly world: World; get seen(): World { return this.world; }
  private readonly tape: Recorder; private i = 0; private readonly ghosts = new Map<string, Plane>();
  constructor(game: Game, tape: Recorder, at: number) {
    this.tape = tape; this.at = Math.max(tape.from, Math.min(at, tape.to - 2));
    // the finished world with its planes and clock replaced
    this.world = Object.create(game.world, { planes: { value: [], writable: true }, time: { value: this.at, writable: true }, crash: { value: null, writable: true }, over: { value: null }, sky: { value: game.world.sky, writable: true }, wet: { value: game.world.wet, writable: true }, alerts: { value: [] } }) as World;
    this.end = game.world.crash; this.tick(0);
  }
  private readonly end: World['crash'];
  get done(): boolean { return this.at >= this.tape.to; }
  tick(dt: number): void {
    this.at = Math.max(this.tape.from, Math.min(this.tape.to, this.at + (this.paused ? 0 : Math.min(dt, 0.1) * this.speed)));
    const s = this.tape.shots; while (this.i > 0 && s[this.i]!.at > this.at) this.i--; while (this.i < s.length - 2 && s[this.i + 1]!.at <= this.at) this.i++;
    const a = s[this.i]!, b = s[this.i + 1] ?? a, k = b === a ? 0 : Math.max(0, Math.min(1, (this.at - a.at) / (b.at - a.at)));
    const w = this.world as unknown as { planes: Plane[]; time: number; crash: World['crash']; sky: World['sky']; wet: number }; w.time = this.at; w.sky = a.sky; w.wet = a.wet; w.crash = this.done ? this.end : null;
    w.planes = [...a.planes].map(([id, p]) => {
      const q = b.planes.get(id) ?? p; let g = this.ghosts.get(id); if (!g) { g = { ...p.plane, touchdown: null }; this.ghosts.set(id, g); }
      NUMBERS.forEach((name, j) => { const from = p.n[j]!, to = q.n[j]!; g[name] = name === 'since' || name === 'due' ? from : name === 'h' ? from + wrap(to - from) * k : from + (to - from) * k; });
      g.id = id; g.phase = p.phase; g.stand = p.stand; g.arrival = p.arrival; g.touchdown = q.touchdown !== null && this.at >= q.touchdown ? q.touchdown : null;
      return g;
    });
  }
}
