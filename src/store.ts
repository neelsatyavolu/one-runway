// Settings, views and best scores, kept in this browser only.
import { type Orbit, isOrbit } from './render/rig.ts';
import { CODE, type Code } from './sim/airport.ts';
import { HELP, type Help, USUAL } from './sim/assistant.ts';
import { OPEN, type OpenShift, isOpenShift } from './sim/scenario.ts';

export interface Settings { volume: number; voice: number; music: number; quality: 'auto' | 'high' | 'medium' | 'low'; /** Draw as often as the screen can show it, not 60 times a second. */ free: boolean; /** What the assistant does at each airport, where the player has said so. */ help: Partial<Record<Code, Help>>; folded: boolean | null; mini: boolean | null; strip: boolean; open: OpenShift; /** Kept since the weather can change: a clear sky picked before that was only the first in the list. */ met: true }
const KEY = 'one-runway:1';
interface Saved { /** Landings and takeoffs handled, in every shift ever played. */ moves: number; /** When this computer last could not keep up with the whole scene; 0 for never. */ slow: number; settings: Settings; best: Record<string, number>; views: (Orbit | null)[]; viewsSfo: (Orbit | null)[]; viewsAtl: (Orbit | null)[] }
/** Each airport has its own places to look from, and its own best for the shift they share. */
const VIEWS = ({ ksan: 'views', ksfo: 'viewsSfo', katl: 'viewsAtl' } as const)[CODE], slot = (id: string): string => (CODE === 'ksan' || id.startsWith(`${CODE.slice(1)}-`) ? id : `${CODE}:${id}`);
const fresh: Saved = { moves: 0, slow: 0, settings: { volume: 0.6, voice: 0.5, music: 0.5, quality: 'auto', free: false, help: {}, folded: null, mini: null, strip: true, open: OPEN, met: true }, best: {}, views: [null, null, null], viewsSfo: [null, null, null], viewsAtl: [null, null, null] };

const share = (v: unknown, or: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : or);
/** Before there was an assistant, a tick in a box let planes taxi by themselves. */
function helped(s: { help?: unknown; autoTaxi?: unknown } | undefined): Settings['help'] {
  const was = s?.help && typeof s.help === 'object' ? (s.help as Record<string, unknown>) : s?.autoTaxi === true ? { ksan: 'ground', ksfo: 'ground' } : {};
  return Object.fromEntries((['ksan', 'ksfo', 'katl'] as const).flatMap((c) => { const v = HELP.find((l) => l === was[c]); return v ? [[c, v]] : []; }));
}
/** What was saved may be old, or edited by hand: anything that makes no sense falls back to the usual. */
export function sensible(s: Partial<Record<keyof Settings | 'autoTaxi', unknown>> | undefined): Settings {
  const f = fresh.settings, quality = (['auto', 'high', 'medium', 'low'] as const).find((q) => q === s?.quality) ?? f.quality;
  return { volume: share(s?.volume, f.volume), voice: share(s?.voice, f.voice), music: share(s?.music, f.music), quality, free: s?.free === true, help: helped(s), folded: typeof s?.folded === 'boolean' ? s.folded : null, mini: typeof s?.mini === 'boolean' ? s.mini : null, strip: s?.strip !== false, open: !isOpenShift(s?.open) ? OPEN : s.met !== true && s.open.sky === 'clear' ? { ...s.open, sky: OPEN.sky } : s.open, met: true };
}
export const scores = (s: unknown): Record<string, number> => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0));
let saved: Saved = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    const kept = (v: unknown): (Orbit | null)[] => [0, 1, 2].map((i) => { const o = Array.isArray(v) ? (v[i] as unknown) : null; return isOrbit(o) ? o : null; });
    return { moves: scores({ n: s.moves }).n ?? 0, slow: scores({ n: s.slow }).n ?? 0, settings: sensible(s.settings), best: scores(s.best), views: kept(s.views), viewsSfo: kept(s.viewsSfo), viewsAtl: kept(s.viewsAtl) };
  } catch { return fresh; }
})();
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window: keep going without saving */ } };

/** What the assistant does here. */
export const help = (): Help => saved.settings.help[CODE] ?? USUAL;
export const settings = (): Settings => saved.settings;
export const moves = (): number => saved.moves;
/** One more movement; answers the count. */
export function moved(): number { saved = { ...saved, moves: saved.moves + 1 }; write(); return saved.moves; }
/** It could not keep up: the light version comes first for a while. Not for good, for it may only have been busy. */
export function struggled(now = Date.now()): void { saved = { ...saved, slow: now }; write(); }
export const isSlow = (now = Date.now()): boolean => saved.slow > 0 && now - saved.slow < 14 * 86400e3;
export const best = (id: string): number => saved.best[slot(id)] ?? 0;
export function change(s: Partial<Settings>): Settings { saved = { ...saved, settings: { ...saved.settings, ...s } }; write(); return saved.settings; }
export const views = (): readonly (Orbit | null)[] => saved[VIEWS];
export function keepView(i: number, o: Orbit | null): void { saved = { ...saved, [VIEWS]: saved[VIEWS].map((v, k) => (k === i ? o : v)) }; write(); }
/** Returns true for a new best. */
export function record(id: string, score: number): boolean {
  if (score <= best(id)) return false;
  saved = { ...saved, best: { ...saved.best, [slot(id)]: Math.round(score) } }; write();
  return true;
}
