// The request a pilot has made, with the time left for it; and points that rise from the plane that earned them.
import type { Game } from '../game.ts';
import { ASKED } from '../sim/requests.ts';
import type { View } from '../view.ts';
import { choose } from './choose.ts';
import { cls, h, text } from './dom.ts';

const count = (s: number): string => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
/** What this plane has asked for, in a few words with the time left; empty when nothing. */
export function askOf(game: Game, id: string): string {
  const w = game.world, r = w.requests.now; return r?.plane === id ? `${ASKED[r.kind].name}. ${ASKED[r.kind].goal} ${count(r.by - w.time)} for +${ASKED[r.kind].points}` : '';
}
/** Seconds left at which it begins to press. */
const SOON = 60;
export class Asks {
  private readonly who = h('b'); private readonly what = h('span.what'); private readonly left = h('span.code'); readonly root: HTMLButtonElement; private readonly game: Game;
  constructor(game: Game) {
    this.game = game;
    this.root = h('button.ask', { type: 'button', hidden: true, title: 'Show this plane’s orders', onclick: () => { const r = game.world.requests.now; if (r) choose(game, r.plane); } }, this.who, this.what, this.left);
  }
  draw(): void {
    const w = this.game.world, r = w.requests.now; if (this.root.hidden !== !r) this.root.hidden = !r; if (!r) return;
    text(this.who, r.plane); text(this.what, `${ASKED[r.kind].name}. ${ASKED[r.kind].goal}`); text(this.left, count(r.by - w.time)); cls(this.root, 'soon', r.by - w.time < SOON); cls(this.root, 'dep', r.kind === 'slot');
  }
}

/** How long a figure stays, in milliseconds: as long as its animation in style.css. */
const RISE = 1900;
export class Rising {
  private seen: number; private up: { e: HTMLElement; plane: string; until: number }[] = [];
  private readonly box: HTMLElement; private readonly game: Game; private readonly view: View;
  constructor(box: HTMLElement, game: Game, view: View) { this.box = box; this.game = game; this.view = view; this.seen = game.world.events.length; }
  draw(now: number): void {
    const { events } = this.game.world;
    for (; this.seen < events.length; this.seen++) {
      const e = events[this.seen]!, plane = e.planes[0]; if (!e.points || !plane || !this.view.spot(plane)?.on) continue;
      const n = h('div.rising', { 'aria-hidden': 'true' }, h('span.code', { className: e.points < 0 ? 'code minus' : 'code plus' }, e.points > 0 ? `+${e.points}` : String(e.points))); this.box.append(n);
      this.up.push({ e: n, plane, until: now + RISE });
    }
    this.up = this.up.filter((u) => { const s = this.view.spot(u.plane); if (now > u.until || !s?.on) { u.e.remove(); return false; } u.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`; return true; });
  }
}
