// Settings and best scores, kept in this browser only.
export interface Settings { volume: number; voice: number; quality: 'auto' | 'high' | 'medium' | 'low'; autoTaxi: boolean; taught: boolean }
const KEY = 'one-runway:1';
interface Saved { settings: Settings; best: Record<string, number> }
const fresh: Saved = { settings: { volume: 0.6, voice: 0.5, quality: 'auto', autoTaxi: false, taught: false }, best: {} };

let saved: Saved = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { settings: { ...fresh.settings, ...s.settings }, best: { ...s.best } };
  } catch { return fresh; }
})();
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window: keep going without saving */ } };

export const settings = (): Settings => saved.settings;
export const best = (id: string): number => saved.best[id] ?? 0;
export function change(s: Partial<Settings>): Settings { saved = { ...saved, settings: { ...saved.settings, ...s } }; write(); return saved.settings; }
/** Returns true for a new best. */
export function record(id: string, score: number): boolean {
  if (score <= best(id)) return false;
  saved = { ...saved, best: { ...saved.best, [id]: Math.round(score) } }; write();
  return true;
}
