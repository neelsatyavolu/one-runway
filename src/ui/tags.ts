// Names over the planes, lines down to them, brackets round the chosen one, and pointers to any that are off the screen.
import type { Game } from '../game.ts';
import { KT } from '../sim/aircraft.ts';
import type { Plane } from '../sim/plane.ts';
import type { View } from '../view.ts';
import { choose } from './choose.ts';
import { describe } from './describe.ts';
import { cls, h, text } from './dom.ts';
import { type Box, type Label, clearOf, holds, leadOf, nearestOn, onEdge, placeLabels } from './layout.ts';

interface Tag { root: HTMLButtonElement; name: HTMLElement; more: HTMLElement; speed: HTMLElement; w: number; key: string; dx: number; dy: number; at: number; /** When it last had room, and since when it has been hidden. */ had: number; gone: number }
/** A tag that was hidden fades in. One that changes places slides there, at most this many pixels: further off it goes at once. */
const FADE = [{ opacity: 0 }, { opacity: 1 }], SLIDE = 220;
/** Milliseconds a tag that found no room stays away, and one that has just lost its room stays on. */
const AWAY = 600, STAYS = 200;
const NS = 'http://www.w3.org/2000/svg';
const line = (name: string) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', name); return p; };

export class Tags {
  hover: string | null = null; hidden = false;
  private readonly svg = document.createElementNS(NS, 'svg'); private readonly under = line('lead under'); private readonly lines = line('lead'); private readonly mark = line('mark'); private readonly soft = line('mark soft');
  private readonly tags = new Map<string, Tag>(); private readonly pointers = new Map<string, HTMLButtonElement>(); private last = new Map<string, number>();
  private readonly box: HTMLElement; private readonly game: Game; private readonly view: View;

  constructor(box: HTMLElement, game: Game, view: View) {
    this.box = box; this.game = game; this.view = view;
    this.svg.append(this.under, this.lines, this.soft, this.mark); box.replaceChildren(this.svg);
  }
  /** What a tag says: more when it matters, less from far away. */
  private words(p: Plane, near: number, hot: boolean): string {
    const d = describe(p);
    if (p.phase === 'final' || p.phase === 'pattern') return d.figure;
    if (p.phase === 'roll' || p.phase === 'rollout') return near > 1500 && !hot ? '' : d.state;
    if (d.wants) return d.figure && d.figure.includes(':') ? `${d.state} ${d.figure}` : d.state;
    if ((near > 1500 || p.phase === 'gate') && !hot) return '';
    if (p.phase === 'taxiOut' && d.side === '' && d.figure) return `${d.state === 'Taxiing' ? 'To' : `${d.state},`} ${d.figure}`;
    return d.state;
  }
  draw(free: Box, taken: readonly Box[], hot: ReadonlySet<string>, card: Box | null, listed = false): void {
    const g = this.game, chosen = g.selected, labels: Label[] = [], away: { p: Plane; x: number; y: number }[] = [];
    const doing = new Map(g.world.planes.map((p) => [p, describe(p)])), rank = (p: Plane) => (p.id === chosen ? 0 : p.id === this.hover ? 1 : doing.get(p)!.wants ? 2 : p.phase === 'gate' || p.phase === 'parked' ? 9 : 4);
    const planes = g.world.planes.map((p) => [rank(p), p] as const).sort((a, b) => a[0] - b[0]).map(([, p]) => p), wanted = new Set<string>();
    for (const p of planes) {
      const s = this.view.spot(p.id), d = doing.get(p)!, still = p.phase === 'parked' || p.phase === 'gate' && p.due > 1e8;
      if (!s) continue;
      const seen = s.on && holds(free, s.x, s.y);
      if (!seen) { if (d.wants && p.id !== chosen) away.push({ p, x: s.x, y: s.y }); continue; }
      if (p.id === chosen && card) continue; // its card says it all
      if ((this.hidden && !d.wants && p.id !== this.hover && p.id !== chosen) || (still && p.id !== this.hover && p.id !== chosen)) continue;
      const t = this.tag(p), more = this.words(p, s.near, p.id === this.hover), speed = `${Math.round(p.v / KT)} kt`, key = `${more} ${speed}`.replace(/\d/g, '0');
      text(t.more, more); text(t.speed, speed);
      if (key !== t.key || !t.w) { t.key = key; t.root.hidden = false; t.w = 0; }
      cls(t.root, 'dep', !p.arrival); cls(t.root, 'wants', d.wants); cls(t.root, 'sel', p.id === chosen); cls(t.root, 'bad', hot.has(p.id));
      wanted.add(p.id); if (!t.w) t.w = Math.ceil(t.root.offsetWidth) || 80;
      labels.push({ id: p.id, x: s.x, y: s.y, w: t.w, h: 24, lift: Math.min(120, 16 + s.size * 0.2) });
    }
    const now = performance.now(), placed = placeLabels(labels.filter((l) => now - this.tags.get(l.id)!.gone > AWAY), free, taken, this.last); this.last = new Map(placed.map((q) => [q.id, q.spot]));
    let path = '';
    const shown = new Set(placed.map((q) => q.id));
    for (const q of placed) {
      const t = this.tags.get(q.id)!, s = this.view.spot(q.id)!; t.had = now; if (t.root.hidden) { t.root.hidden = false; t.root.animate(FADE, 220); t.at = 0; }
      // it keeps its place beside the plane, and slides over when it has to change sides
      const k = now - t.at > 250 ? 1 : 1 - Math.exp(-(now - t.at) / 90); t.at = now; t.dx += (q.x - s.x - t.dx) * k; t.dy += (q.y - s.y - t.dy) * k; 
      const at = { x: s.x + t.dx, y: s.y + t.dy };
      // it may pass over another on the way, but not leave the free part of the screen
      if (at.x < free.x || at.y < free.y || at.x + t.w > free.x + free.w || at.y + 24 > free.y + free.h || Math.hypot(q.x - at.x, q.y - at.y) > SLIDE) { t.dx = q.x - s.x; t.dy = q.y - s.y; } else { q.x = at.x; q.y = at.y; }
      t.root.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      const [x, y] = leadOf({ x: q.x, y: q.y, w: t.w, h: 24 }, s.x, s.y);
      path += `M${x.toFixed(1)} ${y.toFixed(1)}L${s.x.toFixed(1)} ${s.y.toFixed(1)}m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`; // ending in a dot on the plane
    }
    const c = card && chosen ? this.view.spot(chosen) : null;
    if (card && c) { const [x, y] = nearestOn(card, c.x, c.y); path += `M${x.toFixed(1)} ${y.toFixed(1)}L${c.x.toFixed(1)} ${c.y.toFixed(1)}`; }
    this.lines.setAttribute('d', path); this.under.setAttribute('d', path);
    for (const [id, t] of this.tags) if (!wanted.has(id)) { t.root.remove(); this.tags.delete(id); } else if (!shown.has(id) && !t.root.hidden) this.lose(t, id, now);
    this.brackets(this.mark, chosen); this.brackets(this.soft, this.hover === chosen ? null : this.hover);
    this.point(listed ? [] : away, free, [...taken, ...placed.map((q) => ({ x: q.x, y: q.y, w: this.tags.get(q.id)!.w, h: 24 }))]);
  }
  /** No room for this one: it keeps its place a moment longer, in case that was only for a moment. */
  private lose(t: Tag, id: string, now: number): void {
    const s = this.view.spot(id); if (s && t.had && now - t.had < STAYS) { t.root.style.transform = `translate(${(s.x + t.dx).toFixed(1)}px, ${(s.y + t.dy).toFixed(1)}px)`; return; }
    t.root.hidden = true; t.gone = now;
  }
  private brackets(path: SVGPathElement, id: string | null): void {
    const s = id ? this.view.spot(id) : null;
    if (!s?.on) { path.setAttribute('d', ''); return; }
    const a = Math.max(17, Math.min(260, s.size * 0.52)), b = Math.max(13, a * 0.56), n = Math.min(14, a * 0.4), { x, y } = s;
    path.setAttribute('d', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => `M${(x + u! * a).toFixed(1)} ${(y + v! * (b - n)).toFixed(1)}V${(y + v! * b).toFixed(1)}H${(x + u! * (a - n)).toFixed(1)}`).join(''));
  }
  private tag(p: Plane): Tag {
    let t = this.tags.get(p.id); if (t) return t;
    const name = h('b', {}, h('i', { 'aria-hidden': 'true' }, p.arrival ? '▼' : '▲'), p.id), more = h('span'), speed = h('span.kt');
    t = { root: h('button.tag', { type: 'button', 'data-plane': p.id, tabIndex: -1, onclick: () => choose(this.game, p.id), /* only when the pointer goes to the tag, not when the tag comes to the pointer: it would jump away and back for ever */ onpointermove: (e: PointerEvent) => { if (e.movementX || e.movementY) this.hover = p.id; }, onpointerleave: () => { if (this.hover === p.id) this.hover = null; } }, name, more, speed), name, more, speed, w: 0, key: '', dx: 0, dy: 0, at: 0, had: 0, gone: -Infinity };
    this.tags.set(p.id, t); this.box.append(t.root); return t;
  }
  /** Buttons on the edge for planes that need an answer and cannot be seen. */
  private point(away: readonly { p: Plane; x: number; y: number }[], free: Box, taken: readonly Box[]): void {
    const used = [...taken], keep = new Set<string>();
    for (const { p, x, y } of away.slice(0, 5)) {
      let b = this.pointers.get(p.id);
      if (!b) { b = h('button.pointer', { type: 'button', 'data-plane': p.id, tabIndex: -1, title: 'Show this plane', onclick: () => { this.game.select(p.id); this.view.show(p.id); } }, h('i', { 'aria-hidden': 'true' }), h('b', {}, p.id), h('span')); this.pointers.set(p.id, b); this.box.append(b); }
      const state = describe(p).state; if (b.dataset.says !== state) { b.dataset.says = state; text(b.lastElementChild as HTMLElement, state); b.hidden = false; b.dataset.wide = String(b.offsetWidth || 150); } cls(b, 'dep', !p.arrival); // measured only when its words change: that makes the browser lay out the page
      const w = Number(b.dataset.wide), e = onEdge(x, y, free), want = { x: Math.min(Math.max(free.x, e.x - w / 2), free.x + free.w - w), y: Math.min(Math.max(free.y, e.y - 16), free.y + free.h - 32), w, h: 32 };
      const at = clearOf(want, free, used); b.hidden = !at; keep.add(p.id); if (!at) continue;
      used.push(at);
      b.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`; (b.firstElementChild as HTMLElement).style.transform = `rotate(${e.angle.toFixed(2)}rad)`;
    }
    for (const [id, b] of this.pointers) if (!keep.has(id)) { b.remove(); this.pointers.delete(id); }
  }
}
