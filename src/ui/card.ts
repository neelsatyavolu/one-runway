// The card beside the chosen plane: what it is doing, what you can tell it, and its routes.
import { LINES, called } from '../sim/network.ts';
import type { Game } from '../game.ts';
import { advised, type Fit } from '../sim/forecast.ts';
import { KT } from '../sim/aircraft.ts';
import type { Plane } from '../sim/plane.ts';
import type { P2 } from '../sim/geom.ts';
import type { Spot, View } from '../view.ts';
import { settle } from './choose.ts';
import { askOf } from './asks.ts';
import { describe } from './describe.ts';
import { cls, h, text } from './dom.ts';
import { type Box, type Dot, covered, dotted, holds, nearestOn, onEdge, placeCard, shared, type Side, within } from './layout.ts';

const STANDING: ReadonlySet<string> = new Set(['gate', 'parked', 'ready', 'roll', 'rollout']); // the last two already show it

/** Down or not yet out: no runway to name. */
const AT_GATE: ReadonlySet<string> = new Set(['gate', 'parked', 'push', 'taxiIn', 'climb']);
/** Milliseconds between looks for a better place. */
const LOOK = 200;
/** Share of the card that may lie over another panel, such as a line on the radio, before it moves out of the way. */
const CLIPPED = 0.1;
/** Milliseconds in which a card just opened goes straight to its place: the camera may only now be setting off. */
const SETTLE = 120;
export class Card {
  readonly root = h('div.card', { role: 'dialog', 'aria-label': 'Selected plane', hidden: true });
  /** Beside its plane, rather than docked at an edge or lying at the bottom. */
  beside = false;
  /** The space the card takes now. */
  box: Box | null = null;
  /** And where it will stay, once that is known, for tags to keep clear of: they make way once, not at every step of its way there. */
  seat: Box | null = null;
  private readonly name = h('b.code'); private readonly type = h('span.type'); private readonly state = h('span.state'); private readonly figure = h('span.num.code'); private readonly speed = h('span.speed.code');
  private readonly list = h('div.cmds', { role: 'toolbar', 'aria-label': 'Commands' }); private readonly menu = h('div.menu', { hidden: true }); private readonly asked = h('p.note.asked'); private readonly note = h('p.note', { role: 'status' }); private readonly advice = h('p.note.advice', { role: 'status' });
  private readonly show = h('button.show', { type: 'button' }, 'Show me'); private readonly follow = h('button', { type: 'button' }, 'Follow');
  private key = ''; private menuKey = ''; private side: Side | null = null; private at: { x: number; y: number } | null = null; private rest: { x: number; y: number } | null = null; private over = false; private shown = ''; private who: string | null = null; private size = { w: 348, h: 200 };
  private route: readonly P2[] = []; /** Every line on the ground that the card should leave in sight. */ private lines: readonly (readonly P2[])[] = []; private looked = 0; private way: { of: object; points: readonly P2[] } | null = null; private free: Box = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  private readonly game: Game; private readonly view: View;

  constructor(game: Game, view: View) {
    this.game = game; this.view = view;
    this.show.onclick = () => { if (!game.selected) return; view.show(game.selected); game.close(); };
    this.follow.onclick = () => { if (!game.selected) return; if (view.following === game.selected) view.release?.(); else view.setCamera('follow', game.selected); game.close(); };
    this.root.append(h('header', {}, h('div', {}, this.name, this.type), h('button.close', { type: 'button', title: 'Close (Esc)', 'aria-label': 'Close', onclick: () => game.select(null) }, '×'), this.state, this.figure, this.speed),
      this.asked, this.advice, this.list, this.menu, this.note, h('footer', {}, this.follow, this.show));
    this.root.addEventListener('click', settle);
    this.root.onpointerenter = (e) => { this.over = e.pointerType === 'mouse'; }; this.root.onpointerleave = () => { this.over = false; };
    new ResizeObserver(() => { this.size = { w: this.root.offsetWidth, h: this.root.offsetHeight }; }).observe(this.root);
  }

  draw(now: number, fit: Fit | null, free: Box, taken: readonly Box[], sheet: boolean): void {
    const p = this.game.plane;
    if (this.root.hidden !== !p) this.root.hidden = !p;
    if (!p) { this.box = this.seat = null; this.at = this.rest = null; this.over = false; this.who = null; this.side = null; this.view.setRoutes(null, []); this.route = []; this.lines = []; return; }
    if (p.id !== this.who) { this.who = p.id; this.since = now; this.at = this.rest = null; this.side = null; }
    this.write(p); this.commands(!fit || fit.ok ? null : advised(fit) ?? ''); this.routes(p); this.say(now, fit); this.place(now, p, free, taken, sheet);
  }
  private write(p: Plane): void {
    const d = describe(p);
    text(this.name, `${p.arrival ? '▼' : '▲'} ${p.id}`); text(this.type, p.type.name); text(this.state, d.side ? `${d.state}, ${d.side.replace(/^(Not cleared|Cleared|No route)$/, (s) => s.toLowerCase())}` : d.state); text(this.figure, d.figure);
    text(this.speed, [p.city && `${p.arrival ? 'From' : 'To'} ${p.city}`, LINES.length > 1 && !AT_GATE.has(p.phase) && `Rwy ${p.rwy}`, !STANDING.has(p.phase) && `${Math.round(p.v / KT)} kt`].filter(Boolean).join(' · '));
    cls(this.root, 'dep', !p.arrival); cls(this.root, 'wants', d.wants);
    text(this.asked, askOf(this.game, p.id));
    text(this.follow, this.view.following === p.id ? 'Stop following' : 'Follow');
  }
  /** `instead`: it is not safe to go now, so takeoff may not look like the thing to press; perhaps something else does. */
  private commands(instead: string | null): void {
    const g = this.game, list = g.commands().map((c) => (instead === null ? c : { ...c, main: c.id === 'takeoff' ? false : c.main || c.id === instead })), key = `${this.who}|${list.map((c) => `${c.id}${c.label}${c.main ?? ''}`).join()}|${g.menu?.kind}`;
    if (key === this.key) return; this.key = key;
    const held = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
    this.list.replaceChildren(...list.map((c) => h('button', { type: 'button', 'data-id': c.id, className: `cmd${c.main ? ' main' : c.id === 'takeoff' ? ' wide' : ''}${c.danger ? ' danger' : ''}`, 'aria-expanded': c.opens ? String(g.menu?.kind === c.opens) : undefined, onclick: () => g.run(c.id) }, h('kbd', {}, c.key), c.label)));
    this.list.hidden = !!g.menu || !list.length;
    if (held) this.list.querySelector<HTMLElement>(`[data-id="${held}"]`)?.focus({ preventScroll: true }); // redrawn under the keyboard
  }
  private readonly hint = h('span', {}); private readonly again = h('button', { type: 'button', onclick: () => this.game.startOver() }, 'Start over');
  private readonly by = h('p.by', {}, this.hint, this.again);
  private routes(p: Plane): void {
    const g = this.game, m = g.menu, key = m ? `${m.kind}|${m.tab}|${m.tabs.map((t) => `${t.to}${t.shut}`).join()}|${m.items.map((i) => `${i.id}${i.blocked}${i.detail}`).join()}` : '';
    if (key !== this.menuKey) {
      const held = this.menu.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
      this.menuKey = key; this.menu.hidden = !m; this.list.hidden = !!m || !this.list.children.length;
      if (m) this.menu.replaceChildren(h('h3', {}, h('button', { type: 'button', onclick: () => { g.menu = null; } }, '‹ Back'), m.kind === 'exits' ? 'Leave the runway at' : p.arrival ? `Taxi to gate ${p.stand} by` : 'Taxi to', h('button.whole', { type: 'button', onclick: () => this.view.frame(this.route, this.free) }, 'See whole route')),
        ...(m.tabs.length ? [h('div.tabs', { role: 'group', 'aria-label': 'Where to join the runway' }, ...m.tabs.map((t) => h('button', { type: 'button', 'data-id': t.to, 'aria-pressed': String(t.to === m.tab), className: t.shut ? 'shut' : '', title: `Runway ${t.end} at ${t.label}, ${t.note} of runway${t.shut ? '. Every way there is taken' : ''}`, onclick: () => g.tab(t.to) }, h('b', {}, h('i', {}, t.end), called(t.label)), h('span.code', {}, t.note))))] : []),
        ...(m.items.length ? [] : [h('p.no', {}, 'No way open right now')]),
        ...m.items.map((it, i) => { const about = [it.detail, it.blocked && `Meets ${it.blocked} head-on`].filter(Boolean).join('. '), here = () => { if (g.menu) g.menu.on = i; }; return h('button', { type: 'button', 'data-id': it.id, onclick: () => g.choose(i), onpointerenter: here, onfocus: here },
          h('kbd', {}, String(i + 1)), h('span', {}, h('b', {}, it.title), about ? h('span', { className: it.blocked ? 'no' : '' }, about) : null), h('span.num.code', {}, it.figure)); }), ...(m.kind === 'routes' ? [this.by] : []));
      if (held) this.menu.querySelector<HTMLElement>(`[data-id="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    }
    if (m) this.menu.querySelectorAll<HTMLElement>(':scope > button').forEach((b, i) => cls(b, 'on', !m.hover && i === m.on));
    if (m?.kind === 'routes') { text(this.hint, m.hover ? `${m.hover.item.title}, ${m.hover.item.figure}` : m.by.length ? 'Pick more taxiways, or send it' : 'Or pick any taxiway on the airport'); cls(this.by, 'try', !!m.hover); this.again.hidden = !m.by.length || !!m.hover; }
    if (m?.items.length) { this.route = (m.hover?.item ?? m.items[m.on]!).points; this.view.setRoutes(this.route, m.items.filter((_, i) => !!m.hover || i !== m.on).map((i) => i.points)); this.lines = m.items.map((i) => i.points); return; }
    this.route = []; this.lines = [];
    if (p.drive && !p.drive.reverse && p.routed && ['taxiIn', 'taxiOut', 'crossing'].includes(p.phase)) {
      const d = p.drive;
      if (this.way?.of !== d) { const all: P2[] = []; for (let q = 0; q < d.path.length; q += 12) { const a = d.path.at(q); all.push([a.x, a.z]); } const z = d.path.at(d.path.length); all.push([z.x, z.z]); this.way = { of: d, points: all }; }
      this.view.setRoutes(this.way.points, [], d.s + p.type.nose + 2); this.lines = [this.way.points.slice(Math.floor(d.s / 12))];
    } else this.view.setRoutes(null, []);
  }
  private say(now: number, fit: Fit | null): void {
    const last = this.game.lastReply, reply = last && now - last.at < 4000 && !last.reply.ok ? last.reply.text : null;
    text(this.note, reply ?? ''); cls(this.note, 'poor', !!reply);
    text(this.advice, fit ? `${fit.ok ? '✓ ' : ''}${fit.reason}` : ''); cls(this.advice, 'good', !!advised(fit)); cls(this.advice, 'poor', !!fit && !advised(fit));
  }
  private drawn = 0; /** When this plane was chosen. */ private since = 0;
  private place(now: number, p: Plane, free: Box, taken: readonly Box[], sheet: boolean): void {
    // while the camera is on its way there, the card already waits where the plane will be
    const s = this.view.landing?.(p.id) ?? this.view.spot(p.id), seen = !!s?.on && holds(free, s.x, s.y);
    this.show.hidden = seen || p.alt > 1; this.beside = seen && !sheet; cls(this.root, 'low', sheet); this.root.style.maxHeight = sheet ? '' : `${Math.max(160, free.h)}px`; this.free = sheet ? { ...free, h: Math.max(120, free.h - this.size.h) } : free;
    if (sheet) { this.root.style.transform = ''; this.box = this.seat = { x: 0, y: free.y + free.h - this.size.h, w: innerWidth, h: this.size.h }; return; }
    const kept = this.rest && { ...this.rest, ...this.size };
    // it sits still for easy clicking: until the plane runs under it or far away, and always while the pointer is on it
    const over = (b: Box): number => taken.reduce((n, t) => n + shared(b, t), 0), key = `${seen}${this.menuKey}`;
    const inside = !!kept && kept.x + kept.w <= free.x + free.w && kept.y + kept.h <= free.y + free.h && kept.x >= free.x;
    if (kept && this.over && this.shown === key) this.rest = within(free, kept);
    else if (!inside || this.shown !== key || now - this.looked > LOOK || now - this.since < SETTLE) { // just opened, its own size and the plane's way are still being found out
      this.looked = now; const dots = this.lines.flatMap((l) => dotted(this.view.onScreen(l), free)), to = this.want(s, seen, free, taken, dots), under = kept ? covered(kept, dots) : 0, r = s ? Math.min(190, s.size * 0.55) : 0;
      const far = kept ? Math.hypot(to.x - kept.x, to.y - kept.y) : 0, hides = kept ? over(kept) : 0; // never for a few pixels, nor for another side of the plane that is only a little better, nor after a plane that has left the screen
      const clear = !!kept && hides > kept.w * kept.h * CLIPPED && over({ ...to, ...this.size }) < hides * 0.6;
      const run = !!kept && far > 40 && ((under > 1 && covered({ ...to, ...this.size }, dots) < under * 0.6) || (!!s && seen && (gap(kept, s.x, s.y) < r * 0.7 || gap(kept, s.x, s.y) > r + 190)));
      if (!inside || clear || run || this.shown !== key) this.rest = { x: to.x, y: to.y };
      this.shown = key;
    }
    const to = this.rest!, k = this.at && now - this.since > SETTLE ? 1 - Math.exp(-Math.min(0.1, (now - this.drawn) / 1000) * 11) : 1; this.drawn = now; this.at = this.at ? { x: this.at.x + (to.x - this.at.x) * k, y: this.at.y + (to.y - this.at.y) * k } : { x: to.x, y: to.y };
    if (Math.hypot(to.x - this.at.x, to.y - this.at.y) < 0.6) this.at = { x: to.x, y: to.y };
    this.root.style.transform = `translate(${this.at.x.toFixed(1)}px, ${this.at.y.toFixed(1)}px)`;
    this.box = { x: this.at.x, y: this.at.y, w: this.size.w, h: this.size.h }; this.seat = now - this.since > SETTLE ? { ...to, w: this.size.w, h: this.size.h } : null;
  }
  private want(s: Spot | null, seen: boolean, free: Box, taken: readonly Box[], dots: readonly Dot[]): { x: number; y: number } {
    if (s && seen) {
      const b = placeCard({ x: s.x, y: s.y, r: Math.min(190, s.size * 0.55) }, this.size, free, dots, this.side, taken);
      this.side = b.side; return b;
    }
    const e = onEdge(s?.x ?? innerWidth, s?.y ?? 0, free); this.side = null; return placeCard({ x: e.x, y: e.y, r: 0 }, this.size, free, dots, null, taken);
  }
}
const gap = (b: Box, x: number, y: number): number => { const [a, c] = nearestOn(b, x, y); return Math.hypot(a - x, c - y); };
