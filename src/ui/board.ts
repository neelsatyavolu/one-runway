// The list of planes on the left: those waiting for an answer first, then arrivals, then departures.
import type { Game } from '../game.ts';
import { milesOut } from '../sim/approach.ts';
import type { View } from '../view.ts';
import type { Plane } from '../sim/plane.ts';
import { choose } from './choose.ts';
import { describe, inBay } from './describe.ts';
import { cls, h, text } from './dom.ts';

interface Strip { root: HTMLButtonElement; num: HTMLElement; state: HTMLElement; side: HTMLElement }
type Group = 'need' | 'in' | 'out';
const NAMES: Readonly<Record<Group, string>> = { need: 'Needs you', in: 'Arrivals', out: 'Departures' };
const LEAVING: Readonly<Record<string, number>> = { roll: 0, climb: -1, lined: 1, entering: 2, holding: 3, ready: 4, taxiOut: 5, push: 6, gate: 7 };
const rank = (p: Plane): number => p.arrival
  ? p.phase === 'pattern' || p.phase === 'final' ? 1000 + milesOut(p) : p.phase === 'goaround' ? 3000 : p.phase === 'taxiIn' ? 500 + (p.since % 400) / 10 : 0
  : (LEAVING[p.phase] ?? 9) * 10000 + p.since;

/** A plane about to land without a clearance comes before any that is only waiting. */
const urgency = (p: Plane): number => (p.phase === 'final' ? 1e6 - milesOut(p) : p.waiting);

export class Board {
  readonly root = h('section.board', { 'aria-label': 'Planes' });
  folded: boolean; private readonly view: View;
  private readonly fold = h('button.fold', { type: 'button' }); private readonly body = h('div.rows');
  private readonly groups: Record<Group, { root: HTMLElement; rows: HTMLElement; count: HTMLElement }>;
  private readonly strips = new Map<string, Strip>();
  private readonly game: Game; private tight = false; /** Height of the strip under it, px. */ below = 80;
  constructor(game: Game, view: View, folded: boolean, kept: (folded: boolean) => void) {
    this.game = game; this.view = view; this.folded = folded;
    const make = (g: Group) => { const count = h('span.code'), rows = h('div'), root = h('div', { className: `group ${g}` }, h('h2', {}, NAMES[g], count), rows); this.body.append(root); return { root, rows, count }; };
    this.groups = { need: make('need'), in: make('in'), out: make('out') };
    this.fold.onclick = () => { this.folded = !this.folded; kept(this.folded); this.draw(new Set()); };
    this.root.append(this.body, this.fold);
  }
  /** Everything listed, in the order shown. */
  order(): Plane[] {
    const all = this.game.world.planes.filter((p) => inBay(p)), need = all.filter((p) => describe(p).wants).sort((a, b) => urgency(b) - urgency(a)), rest = all.filter((p) => !need.includes(p));
    const by = (s: 'in' | 'out') => rest.filter((p) => inBay(p) === s).sort((a, b) => rank(a) - rank(b));
    return [...need, ...by('in'), ...by('out')];
  }
  draw(hot: ReadonlySet<string>): void {
    const list = this.order(), seen = new Set<string>(), lists: Record<Group, Plane[]> = { need: [], in: [], out: [] };
    for (const p of list) lists[describe(p).wants ? 'need' : inBay(p)!].push(p);
    for (const g of ['need', 'in', 'out'] as const) {
      const box = this.groups[g], hide = (g !== 'need' && this.folded) || !lists[g].length;
      if (box.root.hidden !== hide) box.root.hidden = hide;
      text(box.count, String(lists[g].length));
      if (hide) continue;
      lists[g].forEach((p, i) => { seen.add(p.id); const s = this.strips.get(p.id) ?? this.make(p); this.write(s, p, hot); if (box.rows.children[i] !== s.root) box.rows.insertBefore(s.root, box.rows.children[i] ?? null); });
    }
    for (const [id, s] of this.strips) if (!seen.has(id)) { s.root.remove(); this.strips.delete(id); }
    // more planes than fit get a line each instead of two
    const others = this.folded ? 0 : lists.in.length + lists.out.length, tall = 100 + (lists.need.length + others) * 46, room = innerHeight - 72 - this.below;
    if (!this.tight && tall > room || this.tight && tall < room - 92) { this.tight = !this.tight; cls(this.root, 'tight', this.tight); }
    cls(this.root, 'open', !this.folded); const more = lists.in.length + lists.out.length;
    text(this.fold, !list.length ? 'No planes moving' : this.folded ? `Show all planes (${more + lists.need.length})` : 'Fold list'); this.fold.setAttribute('aria-expanded', String(!this.folded));
  }
  private write(s: Strip, p: Plane, hot: ReadonlySet<string>): void {
    const d = describe(p);
    text(s.num, d.figure); text(s.state, d.state); text(s.side, d.side);
    cls(s.root, 'wants', d.wants); cls(s.root, 'cleared', d.cleared); cls(s.root, 'bad', hot.has(p.id)); cls(s.root, 'dep', !p.arrival);
    s.root.setAttribute('aria-pressed', String(p.id === this.game.selected));
  }
  private make(p: Plane): Strip {
    const s: Strip = { root: h('button.strip', { type: 'button', tabIndex: -1, 'data-plane': p.id }), num: h('span.num.code'), state: h('span.state'), side: h('span.side') };
    s.root.append(h('span', {}, h('b', {}, h('i', { 'aria-hidden': 'true' }, p.arrival ? '▼' : '▲'), p.id), h('small', {}, p.type.icao)), s.num, s.state, s.side);
    // a row in the list means: take me there. On a small screen the open list would lie over the plane it takes you to
    s.root.onclick = () => { choose(this.game, p.id); this.view.setCamera('follow', p.id); if (innerWidth <= 560 && !this.folded) { this.folded = true; this.draw(new Set()); } };
    this.strips.set(p.id, s); return s;
  }
}
