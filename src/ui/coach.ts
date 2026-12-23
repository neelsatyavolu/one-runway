// The first shift's lessons. Each waits for its moment, says one thing, and leaves when it has been done.
import type { Game } from '../game.ts';
import type { View } from '../view.ts';
import { h, text } from './dom.ts';

interface Lesson { id: string; title: string; body: (g: Game) => string; when: (g: Game) => string | null; done: (g: Game, plane: string) => boolean; mark?: string }
const find = (g: Game, f: (p: Game['world']['planes'][number]) => boolean) => g.world.planes.find(f)?.id ?? null;
const lessons: readonly Lesson[] = [
  { id: 'hello', title: 'You have the tower', body: () => 'Drag to move over the airport, scroll to get closer, right-drag to turn. Arrivals are blue ▼, departures amber ▲. The strip along the bottom is the runway over the next five minutes. Planes appear within half a minute: click one, its tag, or its line in the list.', when: () => '', done: (g) => !!g.selected },
  { id: 'land', title: 'Clear them to land', body: (g) => `${find(g, (p) => p.phase === 'final' && !p.cleared) ?? 'This plane'} is lined up for the runway. Click it and choose Clear to land. A plane without a clearance goes around.`, when: (g) => find(g, (p) => p.phase === 'final' && !p.cleared && p.x > 0), done: (g, id) => g.world.plane(id)?.cleared ?? true, mark: 'land' },
  { id: 'taxi', title: 'Ready to taxi', body: () => 'A departure has pushed back. Click it, choose Taxi to runway, and move over the routes to see each one on the airport.', when: (g) => find(g, (p) => p.phase === 'ready'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'ready' || p.routed; }, mark: 'taxi' },
  { id: 'exit', title: 'Off the runway quickly', body: () => 'This plane is slowing down. Pick it and choose an exit. An early exit frees the runway sooner; planes pick their own if you leave them to it.', when: (g) => find(g, (p) => p.phase === 'rollout' && p.v > 30 && !p.exitChosen), done: (g, id) => { const p = g.world.plane(id); return !p || p.exitChosen || p.phase !== 'rollout'; }, mark: 'exit' },
  { id: 'go', title: 'Find the gap', body: () => 'A departure is holding short. Click it: its card says whether it fits, and the outline on the runway strip shows the time it needs. If it fits before the next blue block, clear it for takeoff. If a plane has just landed, line up behind it to save time.', when: (g) => find(g, (p) => p.phase === 'holding'), done: (g, id) => { const p = g.world.plane(id); return !p || p.phase !== 'holding' || p.takeoff; }, mark: 'takeoff' },
  { id: 'squeeze', title: 'Make your own gaps', body: () => 'Tell an arrival to slow down or extend and its block slides right. Immediate takeoff saves about ten seconds. If it will not work, send the arrival around: that costs far less than a conflict.', when: (g) => (g.world.stats.departed > 0 ? find(g, (p) => p.phase === 'pattern' || p.phase === 'final') : null), done: () => false },
];

export class Coach {
  private readonly root = h('div.coach', { role: 'status', hidden: true }); private readonly name = h('b'); private readonly body = h('span');
  private readonly left = new Set(lessons.map((l) => l.id)); private now: { lesson: Lesson; plane: string; since: number } | null = null; private quietUntil = 0;
  private readonly game: Game; private readonly finished: () => void;
  constructor(game: Game, view: View, finished: () => void) {
    this.game = game; this.finished = finished; void view;
    this.root.append(h('button.skip', { type: 'button', onclick: () => { this.left.clear(); this.now = null; this.stop(); } }, 'Skip lessons'), this.name, this.body);
    document.getElementById('hud')!.append(this.root);
  }
  private stop(): void { this.root.remove(); this.finished(); }
  draw(): void {
    const g = this.game, t = g.world.time;
    if (this.now) {
      const { lesson, plane, since } = this.now;
      if (lesson.done(g, plane) || lesson.id === 'squeeze' && t - since > 14 || t - since > 75) { this.left.delete(lesson.id); this.now = null; this.root.hidden = true; this.quietUntil = t + 1.2; if (!this.left.size) this.stop(); return; }
      text(this.body, lesson.body(g));
    } else if (t >= this.quietUntil) for (const l of lessons) {
      if (!this.left.has(l.id)) continue; const plane = l.when(g); if (plane === null) { if (l.id === 'hello') return; continue; }
      this.now = { lesson: l, plane, since: t }; text(this.name, l.title); text(this.body, l.body(g)); this.root.hidden = false; break;
    }
    document.querySelectorAll('.card .cmd').forEach((b) => b.classList.toggle('hint-me', !!this.now?.lesson.mark && (b as HTMLElement).dataset.id === this.now.lesson.mark && g.selected === this.now.plane));
    // on a small screen the card needs the room, and its own button is outlined
    this.root.hidden = !this.now || !!g.menu || (!!g.selected && (innerWidth <= 560 || innerHeight <= 500));
  }
}
