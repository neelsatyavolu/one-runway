// The lessons of an airport's first shift. Each waits for its moment, says one thing, and leaves when it has been done.
import type { Game } from '../game.ts';
import type { View } from '../view.ts';
import { h, text } from './dom.ts';
import { LESSONS, type Lesson } from './lessons.ts';


/** A screen with room for the lesson or the card, not both. */
const small = (): boolean => innerWidth <= 560 || innerHeight <= 500;
/** The lesson's words, for a finger or for a mouse. */
const said = (l: Lesson, plane: string): string => { const s = l.body(plane); return matchMedia('(pointer: coarse)').matches || small() ? s.replace('slide two fingers or right-drag to turn, pinch or scroll to get closer', 'slide two fingers to turn, pinch to get closer').replace('move over the routes to see each one on the airport', 'pick a route').replace(/ Space pauses the game\./, '').replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : s; };

export class Coach {
  private readonly root = h('div.coach', { role: 'status', hidden: true }); private readonly name = h('b'); private readonly body = h('span');
  private readonly lessons: readonly Lesson[]; private readonly left: Set<string>; private now: { lesson: Lesson; plane: string; since: number } | null = null; private quietUntil = 0;
  private readonly game: Game; private readonly finished: () => void;
  constructor(game: Game, view: View, finished: () => void) {
    this.game = game; this.finished = finished; void view; this.lessons = LESSONS[game.world.scenario.id] ?? []; this.left = new Set(this.lessons.map((l) => l.id));
    this.root.append(h('button.skip', { type: 'button', onclick: () => { this.left.clear(); this.now = null; this.stop(); } }, 'Skip lessons'), this.name, this.body);
    document.getElementById('hud')!.append(this.root);
  }
  private stop(): void { document.querySelector('.tools button')?.classList.remove('hint-me'); this.root.remove(); this.finished(); }
  draw(): void {
    const g = this.game, t = g.world.time;
    if (this.now) {
      const { lesson, plane, since } = this.now;
      if (this.lessons.some((l) => l.over?.includes(lesson.id) && this.left.has(l.id) && l.when(g) !== null)) { this.now = null; return; }
      if (lesson.done(g, plane) || lesson.id === 'squeeze' && t - since > 14 || t - since > (lesson.most ?? 75)) { this.left.delete(lesson.id); this.now = null; this.root.hidden = true; this.quietUntil = t + 1.2; if (!this.left.size) this.stop(); return; }
      text(this.body, said(lesson, plane));
    } else if (t >= this.quietUntil && !(small() && g.menu)) for (const l of this.lessons) {
      if (!this.left.has(l.id)) continue; const plane = l.when(g); if (plane === null) { if (l.id === 'hello') return; continue; }
      this.now = { lesson: l, plane, since: t }; text(this.name, l.title); text(this.body, said(l, plane)); this.root.hidden = false;
      if (small() && g.selected && g.selected !== plane) g.select(null); // an old card would hide the new lesson
      break;
    }
    document.querySelector('.tools button')?.classList.toggle('hint-me', this.now?.lesson.id === 'quiet');
    const m = this.now?.lesson.mark, mark = typeof m === 'function' ? m(g, this.now!.plane) : m;
    document.querySelectorAll('.card .cmd').forEach((b) => b.classList.toggle('hint-me', !!this.now && !!mark && (b as HTMLElement).dataset.id === mark && g.selected === this.now.plane));
    // on a small screen the card needs the room, and its own button is outlined
    this.root.hidden = !this.now || !!g.menu || (!!g.selected && small());
  }
}
