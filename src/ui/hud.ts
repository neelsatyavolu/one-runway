// Everything drawn over the airport while a shift is on.
import type { Game } from '../game.ts';
import { milesOut } from '../sim/approach.ts';
import type { Plane } from '../sim/plane.ts';
import type { CameraMode, View } from '../view.ts';
import { describe, inBay } from './describe.ts';
import { cls, h, text } from './dom.ts';
import { Ribbon } from './ribbon.ts';

interface Strip { root: HTMLButtonElement; name: HTMLElement; type: HTMLElement; num: HTMLElement; state: HTMLElement; side: HTMLElement }
interface Tag { root: HTMLDivElement; name: Text; more: HTMLSpanElement }
export interface HudActions { pause(): void; sound(): boolean; camera(mode: CameraMode): void }

const CAMERAS: readonly [CameraMode, string, string][] = [['tower', 'Tower', 'T'], ['t1', 'Terminal 1', ''], ['t2', 'Terminal 2', ''], ['runway', 'Runway', ''], ['overhead', 'Map', 'M'], ['follow', 'Follow', 'C']];

export class Hud {
  private readonly root = document.getElementById('hud')!;
  private readonly labels = document.getElementById('labels')!;
  private readonly clock = h('span.clock.code');
  private readonly weather = h('span.weather');
  private readonly runway = h('span.rwy.code');
  private readonly score = h('span.score.code');
  private readonly speed = h('button', { title: 'Speed (S)' });
  private readonly pauseButton = h('button', { title: 'Pause (Space)' }, 'Pause');
  private readonly cameras = new Map<CameraMode, HTMLButtonElement>();
  private readonly rows = { in: h('div.rows'), out: h('div.rows') };
  private readonly counts = { in: h('span.code'), out: h('span.code') };
  private readonly bar = h('div.bar', { role: 'toolbar', 'aria-label': 'Commands' });
  private readonly menu = h('div.menu', { hidden: true });
  private readonly alert = h('div.alert', { role: 'alert', hidden: true });
  private readonly radio = h('div.radio', { 'aria-live': 'polite' });
  private readonly points = h('div.points');
  private readonly strips = new Map<string, Strip>();
  private readonly tags = new Map<string, Tag>();
  private readonly ribbon: Ribbon;
  private seenRadio = 0; private seenEvents = 0;
  private barKey = ''; private menuKey = '';
  private lastRows = 0;
  private readonly game: Game; private readonly view: View;

  constructor(game: Game, view: View, act: HudActions) {
    this.game = game; this.view = view;
    this.ribbon = new Ribbon((id) => game.select(id));
    this.speed.onclick = () => game.nextSpeed();
    this.pauseButton.onclick = act.pause;
    const sound = h('button.sound', { title: 'Sound (V)', 'aria-pressed': 'false' }, 'Sound');
    sound.onclick = () => { const off = act.sound(); text(sound, off ? 'Muted' : 'Sound'); sound.setAttribute('aria-pressed', String(off)); };
    const cams = CAMERAS.map(([mode, name, key]) => {
      const b = h('button', { title: `${name} view (${key})`, onclick: () => act.camera(mode) }, name);
      this.cameras.set(mode, b); return b;
    });
    const top = h('div.top', {}, this.clock, this.runway, this.weather, h('span.grow'), h('span.tools', {}, ...cams, this.speed, sound, this.pauseButton), this.score);
    const bay = (side: 'in' | 'out', name: string) => h(`section.bay.${side}` as 'section', { 'aria-label': name }, h('h2', {}, name, this.counts[side]), this.rows[side]);
    this.root.replaceChildren(bay('in', 'Arrivals'), bay('out', 'Departures'), top, this.alert, this.points, this.radio,
      h('div.desk', {}, this.menu, this.bar, h('div.ribbon', {}, this.ribbon.canvas)));
    this.labels.replaceChildren();
    const s = game.world.scenario;
    this.weather.append(s.fog > 0.5 ? 'Fog' : s.cloud > 0.7 ? 'Overcast' : s.cloud > 0.3 ? 'Some cloud' : 'Clear', h('span.more', {}, `, wind ${game.world.end}0° ${s.wind} kt`));
    if (game.demo) this.root.hidden = this.labels.hidden = true; else this.root.hidden = this.labels.hidden = false;
  }

  key(e: KeyboardEvent): boolean {
    const g = this.game, m = g.menu;
    if (m) {
      const n = Number(e.key);
      if (n >= 1 && n <= m.items.length) { g.choose(n - 1); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { m.on = (m.on + (e.key === 'ArrowDown' ? 1 : m.items.length - 1)) % m.items.length; return true; }
      if (e.key === 'Enter') { g.choose(m.on); return true; }
      if (e.key === 'Escape') { g.menu = null; return true; }
    }
    const c = g.commands().find((k) => k.key === e.key);
    if (c) { g.run(c.id); return true; }
    if (e.key === 'Tab') { this.step(e.shiftKey ? -1 : 1); return true; }
    if (e.key === 'n' || e.key === 'N') { this.nextWaiting(); return true; }
    if (e.key === 'Escape' && g.selected) { g.select(null); return true; }
    if (e.key === '.' || e.key === ',') { g.nextSpeed(); return true; }
    return false;
  }
  private order(): Plane[] {
    const all = this.game.world.planes.filter((p) => inBay(p));
    return [...this.sorted(all, 'in'), ...this.sorted(all, 'out')];
  }
  private step(by: number): void {
    const list = this.order(); if (!list.length) return;
    const i = list.findIndex((p) => p.id === this.game.selected);
    this.game.select(list[(i + by + list.length) % list.length]!.id);
  }
  /** The plane that has waited longest for an answer. */
  private nextWaiting(): void {
    const list = this.order().filter((p) => describe(p).wants);
    if (!list.length) return;
    const i = list.findIndex((p) => p.id === this.game.selected);
    this.game.select(list[(i + 1) % list.length]!.id);
  }

  private sorted(all: Plane[], side: 'in' | 'out'): Plane[] {
    const rank = (p: Plane) => side === 'in' ? (p.phase === 'pattern' || p.phase === 'final' ? 1000 + milesOut(p) : p.phase === 'goaround' ? 3000 : p.phase === 'taxiIn' ? 500 + (p.since % 400) / 10 : 0)
      : ({ roll: 0, climb: -1, lined: 1, entering: 2, holding: 3, taxiOut: 5, ready: 4, push: 6, gate: 7 } as Record<string, number>)[p.phase]! * 10000 + p.since;
    return all.filter((p) => inBay(p) === side).sort((a, b) => rank(a) - rank(b));
  }

  draw(now: number): void {
    const g = this.game, w = g.world;
    if (g.demo) return;
    const hot = new Set(w.alerts.flatMap((a) => a.planes));
    const s = Math.floor(w.clock) % 86400;
    text(this.clock, `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`);
    text(this.score, String(Math.round(w.score)));
    text(this.runway, `Rwy ${w.end}`);
    text(this.speed, `${g.speed}×`);
    text(this.pauseButton, g.paused ? 'Resume' : 'Pause');
    for (const [mode, b] of this.cameras) b.setAttribute('aria-pressed', String(this.view.mode === mode));
    if (now - this.lastRows > 120) { this.lastRows = now; this.drawRows(hot); this.drawBar(); this.drawRadio(now); this.drawPoints(); }
    const fit = this.ribbon.draw(w, g.plane, hot);
    const note = this.bar.querySelector<HTMLElement>('.note');
    if (note) {
      const reply = g.lastReply && now - g.lastReply.at < 4000 && !g.lastReply.reply.ok ? g.lastReply.reply.text : null;
      text(note, reply ?? fit?.reason ?? ''); cls(note, 'good', !reply && !!fit?.ok); cls(note, 'poor', !!reply || !!fit && !fit.ok);
    }
    this.drawMenu();
    this.drawAlert();
    this.drawTags(hot);
  }

  private drawRows(hot: ReadonlySet<string>): void {
    const all = this.game.world.planes, seen = new Set<string>();
    for (const side of ['in', 'out'] as const) {
      const list = this.sorted(all, side), box = this.rows[side];
      text(this.counts[side], String(list.length));
      list.forEach((p, i) => {
        const key = `${side}:${p.id}`; seen.add(key);
        const s = this.strips.get(key) ?? this.makeStrip(key, p, side);
        const d = describe(p);
        text(s.num, d.figure); text(s.state, d.state); text(s.side, d.side);
        cls(s.root, 'wants', d.wants); cls(s.root, 'cleared', d.cleared); cls(s.root, 'bad', hot.has(p.id));
        s.root.setAttribute('aria-pressed', String(p.id === this.game.selected));
        if (box.children[i] !== s.root) box.insertBefore(s.root, box.children[i] ?? null);
      });
      const none = box.querySelector('.none');
      if (!list.length && !none) box.append(h('p.none', {}, side === 'in' ? 'Nobody inbound yet' : 'Nobody ready yet')); else if (list.length) none?.remove();
    }
    for (const [key, s] of this.strips) if (!seen.has(key)) { s.root.remove(); this.strips.delete(key); }
  }
  private makeStrip(key: string, p: Plane, side: 'in' | 'out'): Strip {
    const name = h('b', {}, h('i', { 'aria-hidden': 'true' }, side === 'in' ? '▼' : '▲'), p.id), type = h('small', {}, p.type.icao);
    const s: Strip = { root: h('button.strip', { type: 'button', tabIndex: -1 }), name, type, num: h('span.num.code'), state: h('span.state'), side: h('span.side') };
    s.root.append(h('span', {}, name, type), s.num, s.state, s.side);
    s.root.onclick = () => this.game.select(p.id);
    s.root.ondblclick = () => this.view.setCamera('follow', p.id);
    this.strips.set(key, s);
    return s;
  }

  private drawBar(): void {
    const g = this.game, p = g.plane, list = g.commands();
    const key = p ? `${p.id}|${list.map((c) => `${c.id}${c.label}${c.main ?? ''}`).join()}|${g.menu?.kind}` : 'none';
    if (key !== this.barKey) {
      this.barKey = key;
      if (!p) this.bar.replaceChildren(h('span.hint', {}, 'Pick a plane: click it, its strip, or press Q for the next one waiting on you'));
      else this.bar.replaceChildren(
        h('div.who', {}, h('b.code', {}, p.id), h('span')),
        ...list.map((c) => h('button.cmd', { type: 'button', 'data-id': c.id, className: `cmd${c.main ? ' main' : ''}${c.danger ? ' danger' : ''}`, 'aria-expanded': c.opens ? String(g.menu?.kind === c.opens) : undefined, onclick: () => g.run(c.id) }, h('kbd', {}, c.key), c.label)),
        h('span.note', { role: 'status' }),
      );
      const danger = this.bar.querySelector('.danger'), note = this.bar.querySelector('.note');
      if (danger && note) danger.before(note);
    }
    const line = this.bar.querySelector<HTMLElement>('.who span');
    if (line && p) { const d = describe(p); text(line, `${p.type.name}, ${d.state[0]!.toLowerCase()}${d.state.slice(1)}`); }
  }

  private drawMenu(): void {
    const g = this.game, m = g.menu;
    const key = m ? `${m.kind}|${m.items.map((i) => `${i.id}${i.blocked}${i.detail}`).join()}` : '';
    if (key !== this.menuKey) {
      this.menuKey = key;
      this.menu.hidden = !m;
      if (m) this.menu.replaceChildren(h('h3', {}, m.kind === 'exits' ? `Where should ${m.plane} leave the runway?` : `Send ${m.plane} which way?`),
        ...(m.items.length ? [] : [h('p.no', {}, 'No way open right now')]),
        ...m.items.map((it, i) => h('button', { type: 'button', onclick: () => g.choose(i), onpointerenter: () => { m.on = i; }, onfocus: () => { m.on = i; } },
          h('kbd', {}, String(i + 1)), h('span', {}, h('b', {}, it.title), h('span', { className: it.blocked ? 'no' : '' }, it.blocked ? `${it.detail}. Meets ${it.blocked} head-on` : it.detail)), h('span.num.code', {}, it.figure))));
    }
    if (m) this.menu.querySelectorAll('button').forEach((b, i) => cls(b, 'on', i === m.on));
    const p = g.plane;
    if (m?.items.length) this.view.setRoutes(m.items[m.on]!.points, m.items.filter((_, i) => i !== m.on).map((i) => i.points));
    else if (p?.drive && !p.drive.reverse && p.routed && ['taxiIn', 'taxiOut'].includes(p.phase)) {
      const d = p.drive, ahead: [number, number][] = [];
      for (let q = d.s; q < d.path.length; q += 12) { const a = d.path.at(q); ahead.push([a.x, a.z]); }
      this.view.setRoutes(null, ahead.length > 1 ? [ahead] : []);
    } else this.view.setRoutes(null, []);
  }

  private drawAlert(): void {
    const a = this.game.world.alerts.find((x) => x.severe) ?? this.game.world.alerts[0];
    if (this.alert.hidden !== !a) this.alert.hidden = !a;
    if (a) { text(this.alert, a.text); cls(this.alert, 'soft', !a.severe); }
  }

  private drawRadio(now: number): void {
    const { radio, time } = this.game.world;
    for (; this.seenRadio < radio.length; this.seenRadio++) {
      const l = radio[this.seenRadio]!;
      const p = h('p', { className: l.from }, l.text); p.dataset.at = String(now);
      this.radio.append(p);
      while (this.radio.children.length > 3) this.radio.firstChild!.remove();
    }
    for (const p of [...this.radio.children] as HTMLElement[]) { const age = now - Number(p.dataset.at); cls(p, 'old', age > 5000); if (age > 11000) p.remove(); }
    void time;
  }
  private drawPoints(): void {
    const { events } = this.game.world;
    for (; this.seenEvents < events.length; this.seenEvents++) {
      const e = events[this.seenEvents]!;
      if (!e.points && e.kind !== 'switch') continue;
      const p = h('p', {}, `${e.text} `, h('span.code', { className: e.points < 0 ? 'code minus' : 'code plus' }, e.points > 0 ? `+${e.points}` : e.points ? String(e.points) : ''));
      this.points.append(p); setTimeout(() => p.remove(), e.points < 0 ? 7000 : 4000);
      while (this.points.children.length > 4) this.points.firstChild!.remove();
    }
  }

  private drawTags(hot: ReadonlySet<string>): void {
    const seen = new Set<string>(), chosen = this.game.selected, sel = chosen ? this.view.spot(chosen) : null;
    const placed: [number, number][] = [];
    const list = this.game.world.planes.filter((p) => p.phase !== 'parked' && (p.phase !== 'gate' || p.id === chosen))
      .sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen));
    for (const p of list) {
      const s = this.view.spot(p.id);
      if (!s?.on) continue;
      // do not stack labels: one that would sit on another is lifted
      let y = s.y - 44;
      for (let i = 0; i < 4 && placed.some(([a, b]) => Math.abs(a - s.x) < 92 && Math.abs(b - y) < 22); i++) y -= 23;
      placed.push([s.x, y]);
      seen.add(p.id);
      let t = this.tags.get(p.id);
      if (!t) {
        const more = h('span'), name = document.createTextNode(p.id);
        t = { root: h('div.tag', { onclick: () => this.game.select(p.id) }, name, more), name, more };
        this.tags.set(p.id, t); this.labels.append(t.root);
      }
      const d = describe(p);
      text(t.more, p.id === chosen ? `${d.state} ${d.figure}` : d.wants ? d.state : p.phase === 'final' ? d.figure : '');
      cls(t.root, 'dep', !p.arrival); cls(t.root, 'sel', p.id === chosen); cls(t.root, 'bad', hot.has(p.id));
      cls(t.root, 'dim', !!sel?.on && p.id !== chosen && Math.abs(sel.x - s.x) < 110 && Math.abs(sel.y - s.y) < 34);
      t.root.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(y)}px) translateX(-50%)`;
    }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.root.remove(); this.tags.delete(id); }
  }
}
