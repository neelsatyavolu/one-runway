// Everything drawn over the airport while a shift is on.
import type { Game } from '../game.ts';
import type { View } from '../view.ts';
import * as store from '../store.ts';
import { Asks, Rising } from './asks.ts';
import { Board } from './board.ts';
import { Card } from './card.ts';
import { choose } from './choose.ts';
import { HELPS } from './helps.ts';
import { describe } from './describe.ts';
import { cls, h, text } from './dom.ts';
import type { Box } from './layout.ts';
import { MiniMap } from './minimap.ts';
import { KT } from '../sim/aircraft.ts';
import { CODE } from '../sim/airport.ts';
import { HELP } from '../sim/assistant.ts';
import { LINES } from '../sim/network.ts';
import { kindOf, outlook } from '../sim/weather.ts';
import type { Fit } from '../sim/forecast.ts';
import { rankOf } from './rank.ts';
import { Ribbon } from './ribbon.ts';
import { Tags } from './tags.ts';
import { ViewBar } from './viewbar.ts';

export interface HudActions { pause(): void; sound(): boolean; muted: boolean }
const NARROW = 860, OPEN = LINES.length > 2 ? 124 : LINES.length > 1 ? 80 : 76, SHUT = 32; // the runway strip's height, open and folded

export class Hud {
  private readonly root = document.getElementById('hud')!;
  private readonly labels = document.getElementById('labels')!;
  private readonly clock = h('span.clock.code');
  private readonly weather = h('span.weather');
  private readonly runway = h('span.rwy.code');
  private readonly score = h('span.score.code'); private readonly calls = h('span.calls.code'); private readonly run = h('span.run', { title: 'Landings and takeoffs in a row without a slip. Every five earn a bonus' });
  private readonly speed = h('button', { type: 'button', title: 'Speed (, and .)' });
  private readonly pauseButton = h('button', { type: 'button', title: 'Pause (Space)' }, 'Pause');
  private readonly helper = h('button.helper', { type: 'button' });
  private readonly alert = h('div.alert', { role: 'alert', hidden: true });
  private readonly quiet = h('button.quiet', { type: 'button', hidden: true });
  private readonly radio = h('div.radio', { 'aria-live': 'polite' });
  private readonly points = h('div.points'); private readonly asks: Asks; private readonly rising: Rising;
  private readonly top: HTMLElement;
  readonly board: Board; readonly card: Card; readonly tags: Tags; readonly views: ViewBar; readonly mini: MiniMap;
  private readonly ribbon: Ribbon; private readonly strip = h('div.ribbon'); private readonly stripFold = h('button.fold', { type: 'button' });
  private get rib(): number { return this.ribbon.folded ? SHUT : OPEN; }
  private readonly view: View;
  private seenRadio = 0; private seenEvents = 0; private lastRows = 0;
  private readonly game: Game;

  constructor(game: Game, view: View, act: HudActions) {
    this.game = game; this.view = view;
    this.ribbon = new Ribbon((id) => choose(game, id));
    this.board = new Board(game, view, store.settings().folded ?? innerWidth <= NARROW, (folded) => store.change({ folded }));
    this.card = new Card(game, view); this.tags = new Tags(this.labels, game, view); this.views = new ViewBar(view, () => game.selected);
    this.asks = new Asks(game); this.rising = new Rising(this.labels, game, view); this.seenEvents = game.world.events.length;
    this.mini = new MiniMap(view, (id) => choose(game, id), !(store.settings().mini ?? (innerWidth > 560 && innerHeight > 500)), (folded) => { store.change({ mini: !folded }); this.measure(); });
    this.speed.onclick = () => game.nextSpeed(); this.helper.onclick = () => { store.change({ help: { ...store.settings().help, [CODE]: HELP[(HELP.indexOf(store.help()) + 1) % HELP.length]! } }); game.assistant.help = store.help(); this.nameHelp(); }; this.nameHelp();
    this.pauseButton.onclick = act.pause; this.quiet.onclick = () => { game.skipping = !game.skipping; };
    const sound = h('button.sound', { type: 'button', title: 'Sound (V)', 'aria-pressed': String(act.muted) }, act.muted ? 'Muted' : 'Sound');
    sound.onclick = () => { const off = act.sound(); text(sound, off ? 'Muted' : 'Sound'); sound.setAttribute('aria-pressed', String(off)); };
    this.top = h('div.top', {}, this.clock, this.runway, this.weather, h('span.grow'), this.views.root, h('span.tools', {}, this.speed, this.helper, sound, this.pauseButton), this.calls, this.run, this.score);
    this.root.replaceChildren(this.board.root, this.asks.root, this.points, this.radio, this.mini.root, this.card.root, this.top, this.alert, this.quiet, this.strip);
    // on a small screen the list makes room for a warning, however many lines it takes
    const warn = (): void => this.root.style.setProperty('--warn', `${this.alert.offsetHeight ? this.alert.offsetHeight + 6 : 0}px`); warn(); new ResizeObserver(warn).observe(this.alert); void document.fonts?.ready.then(() => { this.topFor = ''; }); // measured in the real typeface
    this.strip.append(this.stripFold, this.ribbon.canvas); this.stripFold.onclick = () => this.foldStrip(!this.ribbon.folded); this.foldStrip(!store.settings().strip);
    this.weather.append(this.sky, this.wind, this.soon);
    this.root.hidden = this.labels.hidden = game.demo !== null;
  }

  private nameHelp(): void { this.helper.hidden = this.game.world.scenario.assist; const l = HELPS[this.game.assistant.help]; this.helper.replaceChildren(l.short[0], h('span.wide', {}, l.short[1])); this.helper.title = `${l.about} Click to change`; }

  /** Folds the runway strip away, or brings it back; the airport and the panels above it take the room. */
  private foldStrip(folded: boolean): void {
    this.ribbon.folded = this.ribbon.canvas.hidden = folded; cls(this.strip, 'folded', folded); this.root.style.setProperty('--rib', `${this.rib}px`); this.board.below = this.rib;
    const runways = LINES.length > 1 ? 'runways' : 'runway'; text(this.stripFold, folded ? `Show ${runways}` : 'Fold'); this.stripFold.title = `${folded ? 'Show' : 'Fold'} the ${runways} strip (L)`; this.stripFold.setAttribute('aria-expanded', String(!folded));
    if (store.settings().strip === folded) store.change({ strip: !folded });
  }

  /** F6 steps into the buttons on the screen; there Tab, Enter and Space do what they do on any page, until Escape. */
  private roaming = false;
  roam(e: KeyboardEvent): boolean {
    const on = document.activeElement as HTMLElement | null;
    if (e.key === 'F6') { e.preventDefault(); const list = [this.card.root, this.top, this.board.root, this.mini.root, this.strip].filter((r) => !r.hidden), next = list[(list.findIndex((r) => r.contains(on)) + 1) % list.length]!; this.roaming = true; [...next.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]):not(:disabled):not(.close)')].find((q) => q.offsetWidth)?.focus(); return true; }
    if (!this.roaming) return false;
    if (e.key === 'Escape' || !this.root.contains(on)) { this.roaming = false; on?.blur(); return e.key === 'Escape'; }
    return e.key === 'Tab' || e.key === 'Enter' || e.key === ' ';
  }

  key(e: KeyboardEvent): boolean {
    const g = this.game, m = g.menu;
    if (e.shiftKey && /^Digit[1-3]$/.test(e.code)) return this.views.recall(Number(e.code[5]) - 1);
    if (m) {
      const n = Number(e.key);
      if (n >= 1 && n <= m.items.length) { g.choose(n - 1); return true; }
      if (/^\d$/.test(e.key)) return true; // the plane's other orders are out of sight, so their keys do nothing
      if (m.items.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { m.on = (m.on + (e.key === 'ArrowDown' ? 1 : m.items.length - 1)) % m.items.length; return true; }
      if (m.tabs.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { g.tab(e.key === 'ArrowRight' ? 1 : -1); return true; }
      if (e.key === 'Enter') { g.choose(m.on); return true; }
      if (e.key === 'Escape') { g.menu = null; return true; }
    }
    const c = g.commands().find((k) => k.key === e.key);
    if (c) { g.run(c.id); return true; }
    if (e.key === 'Tab') { this.step(e.shiftKey ? -1 : 1); return true; }
    if (e.key === 'n' || e.key === 'N') { this.nextWaiting(); return true; }
    if (e.key === 'b' || e.key === 'B') { this.mini.toggle(); return true; }
    if (e.key === 'l' || e.key === 'L') { this.foldStrip(!this.ribbon.folded); return true; }
    if (e.key === 'h' || e.key === 'H') { this.tags.hidden = !this.tags.hidden; return true; }
    if (e.key === 'Escape' && (g.selected || this.view.following)) { g.select(null); this.view.release?.(); return true; }
    if (e.key === '.' || e.key === ',') { g.nextSpeed(e.key === '.' ? 1 : -1); return true; }
    return false;
  }
  private step(by: number): void {
    const list = this.board.order(); if (!list.length) return;
    const i = list.findIndex((p) => p.id === this.game.selected);
    this.game.select(list[(i + by + list.length) % list.length]!.id);
  }
  /** The plane that has waited longest for an answer, then the next. */
  private nextWaiting(): void {
    const list = this.board.order().filter((p) => describe(p).wants); if (!list.length) return;
    this.game.select(list[(list.findIndex((p) => p.id === this.game.selected) + 1) % list.length]!.id);
  }

  private readonly sky = h('span', {}); private readonly wind = h('span.more', {}); private readonly soon = h('span.soon', {}); private lastSky = -1;
  /** What the sky is doing, and what it will do next. */
  private drawSky(): void {
    const w = this.game.world, m = Math.floor(w.clock / 30); if (m === this.lastSky) return; this.lastSky = m;
    const kind = kindOf(w.sky), name = kind[0]!.toUpperCase() + kind.slice(1), next = outlook(w), wind = `wind ${w.end.slice(0, 2)}0° ${Math.max(0, Math.round(w.headwind / KT))} kt`;
    text(this.sky, name); text(this.wind, `, ${wind}`); text(this.soon, next ?? ''); this.weather.title = `${name}, ${wind}${next ? `. ${next}` : ''}`;
  }

  private lastStrip = 0; private stripFor: string | null = null; private fit: Fit | null = null;
  draw(now: number): void {
    const g = this.game, w = g.world;
    if (g.demo) return;
    const hot = new Set(w.alerts.flatMap((a) => a.planes)), s = Math.floor(w.clock) % 86400;
    text(this.clock, `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`);
    const lives = w.scenario.lives, n = w.stats.conflicts; this.calls.hidden = !lives; if (lives) { text(this.calls, innerWidth <= 560 ? `${n}/${lives}` : `${n}/${lives} close calls`); this.calls.title = `The shift ends at ${lives} close calls`; cls(this.calls, 'last', n >= lives - 1); }
    text(this.score, String(Math.round(w.score))); text(this.runway, `Rwy ${[...w.flow.arrive].sort().join(' ')}`); if (LINES.length > 1) this.runway.title = `Landing on ${w.flow.arrive.join(' and ')}, taking off from ${w.flow.depart.join(', ')}`; text(this.speed, `${g.speed}×`);
    text(this.pauseButton, g.paused ? 'Resume' : 'Pause');
    if (now - this.lastRows > 120) { this.lastRows = now; this.board.draw(hot); this.views.draw(); this.drawRadio(now); this.drawPoints(); this.asks.draw(); this.drawSky(); const run = w.requests.run; this.run.hidden = run < 2; text(this.run, `${run} clean`); this.fitTop(); this.measure(); }
    this.rising.draw(now);
    this.drawAlert(); this.mini.draw(now, g.seen, g.selected, hot, g.menu?.hover?.item.points ?? g.menu?.items[g.menu.on]?.points ?? []);
    // the strip creeps by a few pixels a second, so it need not be drawn afresh every frame, nor, unless frames are slow to come, in the one that goes over the list
    if ((now - this.lastStrip > (now === this.lastRows ? 180 : 90)) || this.stripFor !== g.selected) { this.lastStrip = now; this.stripFor = g.selected; this.fit = this.ribbon.draw(w, g.plane, hot); }
    const fit = this.fit, sheet = innerWidth <= 560;
    this.card.draw(now, fit, this.free, this.fixed, sheet);
    this.tags.draw(this.free, this.card.seat ? [...this.fixed, this.card.seat] : this.fixed, hot, this.card.beside ? this.card.box : null,
      innerWidth <= NARROW && !this.board.folded); // the open list on a small screen names everyone who waits
  }
  /** The top bar leaves out what matters least until the score is on the screen; on a small one it has rows, or a list to push along, instead. */
  private topFor = '';
  private fitTop(): void {
    const key = [innerWidth, innerHeight, ...[this.score, this.run, this.calls, this.weather, this.helper, this.pauseButton].map((e) => (e.hidden ? 0 : e.textContent!.length))].join(' '); if (key === this.topFor) return; this.topFor = key;
    const own = innerWidth <= 860 || innerHeight <= 500;
    for (let n = 0; n <= 6; n++) { for (let k = 1; k <= 6; k++) cls(this.top, `s${k}`, !own && k <= n); if (own || this.score.getBoundingClientRect().right <= innerWidth - 8) return; }
  }

  /** What is left of the screen for cards and tags, and the panels standing in it. */
  private free: Box = { x: 12, y: 60, w: 600, h: 400 }; private fixed: Box[] = [];
  private measure(): void {
    // on a phone the open card takes the lower part of the screen, and the list scrolls in what is left
    const sheet = innerWidth <= 560 && !this.card.root.hidden, b = this.board.root; b.style.maxHeight = sheet ? `${Math.max(110, innerHeight - this.rib - this.card.root.offsetHeight - b.offsetTop - 8)}px` : '';
    this.root.style.setProperty('--mini-h', `${this.mini.root.offsetHeight + 8}px`); // the lesson and, on a phone, the radio stand above it
    const top = this.top.offsetHeight + 8, list = this.board.root.getBoundingClientRect(), wide = innerWidth > NARROW && !this.board.folded;
    const x = wide ? list.right + 10 : 8;
    this.free = { x, y: top, w: innerWidth - x - 8, h: innerHeight - top - this.rib - 8 };
    const boxes = [...(wide ? [] : [this.board.root]), this.radio, this.asks.root, this.points, this.alert, this.quiet, this.mini.root, ...this.root.querySelectorAll<HTMLElement>('.coach')];
    this.fixed = boxes.filter((e) => !e.hidden && e.offsetHeight > 0).map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height }));
  }

  private drawAlert(): void {
    const a = this.game.world.alerts.find((x) => x.severe) ?? this.game.world.alerts[0];
    if (a) { text(this.alert, a.text); cls(this.alert, 'soft', !a.severe); }
    if (this.alert.hidden !== !a) this.alert.hidden = !a;
    const g = this.game, wait = g.world.quiet, on = g.skipping || wait > 120, at = Math.ceil((g.world.clock + wait) / 60) % 1440;
    if (this.quiet.hidden === on) this.quiet.hidden = !on;
    if (on) text(this.quiet, g.skipping ? 'Skipping ahead' : `Quiet until ${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}. Skip ahead`);
  }
  private drawRadio(now: number): void {
    const { radio } = this.game.world;
    for (; this.seenRadio < radio.length; this.seenRadio++) {
      const l = radio[this.seenRadio]!, p = h('p', { className: l.from }, l.text); p.dataset.at = String(now);
      this.radio.append(p);
      while (this.radio.children.length > 3) this.radio.firstChild!.remove();
    }
    for (const p of [...this.radio.children] as HTMLElement[]) { const age = now - Number(p.dataset.at); cls(p, 'old', age > 5000); if (age > 9000) p.remove(); }
  }
  private drawPoints(): void {
    const { events } = this.game.world;
    for (; this.seenEvents < events.length; this.seenEvents++) {
      const e = events[this.seenEvents]!;
      if (e.kind === 'landed' || e.kind === 'departed') { const n = store.moved(), r = rankOf(n); if (n > 1 && r.name !== rankOf(n - 1).name) this.tell(`You are now ${/^[AEIOU]/.test(r.name) ? 'an' : 'a'} ${r.name.toLowerCase()}`, 0, 9000); }
      if (!e.points && !['switch', 'request', 'hour', 'sky'].includes(e.kind)) continue;
      this.tell(e.text, e.points, e.kind === 'hour' || e.kind === 'sky' ? 9000 : e.points < 0 ? 6000 : 3500);
    }
  }
  private tell(words: string, points: number, stay: number): void {
    const p = h('p', {}, `${words} `, h('span.code', { className: points < 0 ? 'code minus' : 'code plus' }, points > 0 ? `+${points}` : points ? String(points) : ''));
    this.points.append(p); while (this.points.children.length > 3) this.points.firstChild!.remove(); setTimeout(() => p.remove(), stay);
  }
}
