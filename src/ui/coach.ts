// The first shift's lessons. Each waits for its moment, says one thing, and leaves when it has been done.
import { turnedOff } from '../sim/exits.ts';
import type { Game } from '../game.ts';
import type { View } from '../view.ts';
import { advised, fitNow } from '../sim/forecast.ts';
import { RUNWAY } from '../sim/network.ts';
import { h, text } from './dom.ts';

interface Lesson { id: string; title: string; body: (plane: string) => string; when: (g: Game) => string | null; done: (g: Game, plane: string) => boolean; mark?: string }
const find = (g: Game, f: (p: Game['world']['planes'][number]) => boolean) => g.world.planes.find(f)?.id ?? null;
/** A screen with room for the lesson or the card, not both. */
const small = (): boolean => innerWidth <= 560 || innerHeight <= 500;
/** Waiting for the player to say something. */
const needy = (p: Game['world']['planes'][number]) => p.phase === 'ready' || p.phase === 'holding' || p.phase === 'final' && !p.cleared;
const lessons: readonly Lesson[] = [
  { id: 'hello', title: 'You have the tower', body: () => 'Drag to move over the airport, slide two fingers or right-drag to turn, pinch or scroll to get closer. Arrivals are blue ▼, departures amber ▲. The strip along the bottom is the runway over the next five minutes. Planes appear within half a minute: click one, its tag, or its line in the list.', when: () => '', done: (g) => !!g.selected },
  { id: 'early', title: 'Set the spacing early', body: (id) => `${id} is still far out. Click it and choose Slow down, to buy time before it lands: the gap ahead of its block on the strip grows. The earlier you say it, the more it buys.`, when: (g) => (g.world.stats.landed ? null : find(g, (p) => p.phase === 'pattern' && p.speedMode === 'normal')), done: (g, id) => { const p = g.world.plane(id); return !p || p.speedMode !== 'normal' || p.phase !== 'pattern' || g.world.planes.some((q) => q.phase === 'final' && !q.cleared); }, mark: 'slow' },
  { id: 'land', title: 'Clear them to land', body: (id) => `${id} is lined up for the runway. Click it and choose Clear to land. A plane without a clearance goes around.`, when: (g) => find(g, (p) => p.phase === 'final' && !p.cleared && p.x > 0), done: (g, id) => g.world.plane(id)?.cleared ?? true, mark: 'land' },
  { id: 'quiet', title: 'A quiet minute', body: () => 'Nobody needs you until the next plane lands. Press 1× at the top to make time run faster: 2×, then 4×, then back to 1×. Space pauses the game.', when: (g) => (g.speed === 1 && g.world.planes.some((p) => (p.phase === 'pattern' || p.phase === 'final' && p.cleared) && p.x > RUNWAY.length + 3500) && !g.world.planes.some(needy) ? '' : null), done: (g) => g.speed !== 1 || g.world.planes.some(needy) || g.world.planes.some((p) => p.phase === 'flare') },
  { id: 'taxi', title: 'Ready to taxi', body: (id) => `${id} has pushed back from its gate. Click it, choose Taxi to runway, and move over the routes to see each one on the airport.`, when: (g) => find(g, (p) => p.phase === 'ready'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'ready' || p.routed; }, mark: 'taxi' },
  { id: 'exit', title: 'Off the runway quickly', body: (id) => `${id} is slowing down. Click it and choose an exit. An early exit frees the runway sooner; planes pick their own if you leave them to it.`, when: (g) => find(g, (p) => p.phase === 'rollout' && p.v > 30 && !p.exitChosen && !turnedOff(g.world, p)), done: (g, id) => { const p = g.world.plane(id); return !p || p.exitChosen || p.phase !== 'rollout' || turnedOff(g.world, p); }, mark: 'exit' },
  { id: 'go', title: 'Find the gap', body: (id) => `${id} is waiting at the runway. Click it: its card says whether it fits, and the outline on the runway strip shows the time it needs. If it fits before the next blue block, clear it for takeoff. If a plane has just landed, line up behind it to save time.`, when: (g) => find(g, (p) => p.phase === 'holding'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'holding' || p.takeoff; }, mark: 'takeoff' },
  { id: 'squeeze', title: 'Make your own gaps', body: () => 'Slowing or extending an arrival opens room before it; speeding one up opens room behind it. Immediate takeoff saves about ten seconds. If it will not work, send the arrival around: that costs far less than a conflict.', when: (g) => (g.world.stats.departed > 0 ? find(g, (p) => p.phase === 'pattern' || p.phase === 'final') : null), done: () => false },
];

/** The lesson's words, for a finger or for a mouse. */
const said = (l: Lesson, plane: string): string => { const s = l.body(plane); return matchMedia('(pointer: coarse)').matches || small() ? s.replace('slide two fingers or right-drag to turn, pinch or scroll to get closer', 'slide two fingers to turn, pinch to get closer').replace('move over the routes to see each one on the airport', 'pick a route').replace(/ Space pauses the game\./, '').replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : s; };

export class Coach {
  private readonly root = h('div.coach', { role: 'status', hidden: true }); private readonly name = h('b'); private readonly body = h('span');
  private readonly left = new Set(lessons.map((l) => l.id)); private now: { lesson: Lesson; plane: string; since: number } | null = null; private quietUntil = 0;
  private readonly game: Game; private readonly finished: () => void;
  constructor(game: Game, view: View, finished: () => void) {
    this.game = game; this.finished = finished; void view;
    this.root.append(h('button.skip', { type: 'button', onclick: () => { this.left.clear(); this.now = null; this.stop(); } }, 'Skip lessons'), this.name, this.body);
    document.getElementById('hud')!.append(this.root);
  }
  private stop(): void { document.querySelector('.tools button')?.classList.remove('hint-me'); this.root.remove(); this.finished(); }
  draw(): void {
    const g = this.game, t = g.world.time;
    if (this.now) {
      const { lesson, plane, since } = this.now;
      // a landing lasts seconds and a gap comes again: the plane at the runway can wait for its lesson
      if (lesson.id === 'go' && this.left.has('exit') && lessons.find((l) => l.id === 'exit')!.when(g)) { this.now = null; return; }
      if (lesson.done(g, plane) || lesson.id === 'squeeze' && t - since > 14 || t - since > 75) { this.left.delete(lesson.id); this.now = null; this.root.hidden = true; this.quietUntil = t + 1.2; if (!this.left.size) this.stop(); return; }
      text(this.body, said(lesson, plane));
    } else if (t >= this.quietUntil && !(small() && g.menu)) for (const l of lessons) {
      if (!this.left.has(l.id)) continue; const plane = l.when(g); if (plane === null) { if (l.id === 'hello') return; continue; }
      this.now = { lesson: l, plane, since: t }; text(this.name, l.title); text(this.body, said(l, plane)); this.root.hidden = false;
      if (small() && g.selected && g.selected !== plane) g.select(null); // an old card would hide the new lesson
      break;
    }
    document.querySelector('.tools button')?.classList.toggle('hint-me', this.now?.lesson.id === 'quiet');
    // at the runway, whatever the card says is safe: nothing while the plane should wait
    const at = this.now?.lesson.id === 'go' ? g.world.plane(this.now.plane) : null, mark = at ? advised(fitNow(g.world, at)) : this.now?.lesson.mark;
    document.querySelectorAll('.card .cmd').forEach((b) => b.classList.toggle('hint-me', !!this.now && !!mark && (b as HTMLElement).dataset.id === mark && g.selected === this.now.plane));
    // on a small screen the card needs the room, and its own button is outlined
    this.root.hidden = !this.now || !!g.menu || (!!g.selected && small());
  }
}
