// Settings, views and best scores, kept in this browser only.
import { type Orbit, isOrbit } from './render/rig.ts';
import { OPEN, type OpenShift, isOpenShift } from './sim/scenario.ts';

export interface Settings { volume: number; voice: number; quality: 'auto' | 'high' | 'medium' | 'low'; autoTaxi: boolean; folded: boolean | null; open: OpenShift }
const KEY = 'one-runway:1';
interface Saved { settings: Settings; best: Record<string, number>; views: (Orbit | null)[] }
const fresh: Saved = { settings: { volume: 0.6, voice: 0.5, quality: 'auto', autoTaxi: false, folded: null, open: OPEN }, best: {}, views: [null, null, null] };

let saved: Saved = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { settings: { ...fresh.settings, ...s.settings, open: isOpenShift(s.settings?.open) ? s.settings.open : OPEN }, best: { ...s.best }, views: [0, 1, 2].map((i) => (isOrbit(s.views?.[i]) ? s.views[i] : null)) };
  } catch { return fresh; }
})();
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window: keep going without saving */ } };

export const settings = (): Settings => saved.settings;
export const best = (id: string): number => saved.best[id] ?? 0;
export function change(s: Partial<Settings>): Settings { saved = { ...saved, settings: { ...saved.settings, ...s } }; write(); return saved.settings; }
export const views = (): readonly (Orbit | null)[] => saved.views;
export function keepView(i: number, o: Orbit | null): void { saved = { ...saved, views: saved.views.map((v, k) => (k === i ? o : v)) }; write(); }
/** Returns true for a new best. */
export function record(id: string, score: number): boolean {
  if (score <= best(id)) return false;
  saved = { ...saved, best: { ...saved.best, [id]: Math.round(score) } }; write();
  return true;
}
