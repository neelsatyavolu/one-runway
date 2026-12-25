// Buttons for the places to look from, and three views of the player's own.
import type { Orbit } from '../render/rig.ts';
import type { CameraMode, View } from '../view.ts';
import { ATL, SFO } from '../render/site.ts';
import * as store from '../store.ts';
import { h } from './dom.ts';

const PLACES: readonly [CameraMode, string, string][] = [['field', 'Airport', 'O'], ['tower', 'Tower', 'T'], ['t1', ATL ? 'Piers T–B' : 'Terminal 1', 'Y'], ['t2', ATL ? 'Piers C–D' : SFO ? 'Terminal 3' : 'Terminal 2', 'U'], ...(SFO || ATL ? [['intl', ATL ? 'Piers E–F' : 'International', 'I'] as [CameraMode, string, string]] : []), ['runway', 'Runway', 'G'], ['overhead', 'Map', 'M'], ['follow', 'Follow', 'C']];
export const placeFor = (key: string): CameraMode | null => PLACES.find(([, , k]) => k === key.toUpperCase())?.[0] ?? null;

export class ViewBar {
  readonly root = h('span.views', { role: 'group', 'aria-label': 'Views' });
  private readonly buttons = new Map<CameraMode, HTMLButtonElement>();
  private readonly mine = h('div.mine', { hidden: true }); private readonly open = h('button', { type: 'button', title: 'Keep and recall your own views (Shift 1 to 3)', 'aria-expanded': 'false' }, 'My views');
  private readonly view: View; private readonly chosen: () => string | null;
  constructor(view: View, chosen: () => string | null) {
    this.view = view; this.chosen = chosen;
    for (const [mode, name, key] of PLACES) { const b = h('button', { type: 'button', title: `${name} view (${key})`, onclick: () => (mode === 'follow' && view.following && view.following === (chosen() ?? view.following) ? view.release?.() : view.setCamera(mode, chosen())), 'aria-label': `${name} view` }, ...(name === 'International' ? ['Int', h('span.wide', {}, 'ernationa'), 'l'] : name.startsWith('Terminal') ? ['T', h('span.wide', {}, 'erminal '), name.slice(-1)] : name.startsWith('Piers') ? [h('span.wide', {}, 'Piers '), name.slice(6)] : [name])); this.buttons.set(mode, b); this.root.append(b); }
    this.open.onclick = () => { this.mine.hidden = !this.mine.hidden; this.open.setAttribute('aria-expanded', String(!this.mine.hidden)); this.list(); };
    if (!view.kept) this.root.style.display = 'none'; // the flat map has only one view
    if (view.kept) this.root.append(h('span.own', {}, this.open, this.mine));
  }
  private list(): void {
    const row = (o: Orbit | null, i: number) => h('div', {}, h('span', {}, `View ${i + 1}`),
      o ? h('button', { type: 'button', onclick: () => { this.recall(i); this.shut(); } }, 'Go') : h('span.none', {}, 'Empty'),
      h('button', { type: 'button', onclick: () => { store.keepView(i, this.view.kept ?? null); this.list(); } }, o ? 'Replace' : 'Save this view'));
    this.mine.replaceChildren(...store.views().map(row));
  }
  private shut(): void { this.mine.hidden = true; this.open.setAttribute('aria-expanded', 'false'); }
  recall(i: number): boolean { const o = store.views()[i]; if (o) this.view.recall?.(o); return !!o; }
  draw(): void {
    for (const [mode, b] of this.buttons) { b.setAttribute('aria-pressed', String(this.view.mode === mode && (mode !== 'follow' || !this.chosen() || this.view.following === this.chosen()))); if (mode === 'follow') { b.disabled = !this.chosen() && !this.view.following; b.title = b.getAttribute('aria-pressed') === 'true' ? 'Stop following (C)' : 'Follow the chosen plane (C)'; } }
  }
}
