// A shift without an end, kept in this browser so it can go on another day: one for each airport. The world itself goes
// into IndexedDB; a few words about it stay where the title screen can read them at once.
import { CODE } from './sim/airport.ts';
import type { Scenario } from './sim/scenario.ts';
import { type Snapshot, restore, snapshot } from './sim/snapshot.ts';
import type { World } from './sim/world.ts';

/** What the title shows, and enough to begin at the same hour with the same score should the airport have changed. */
export interface About { at: number; clock: number; score: number; stats: World['stats']; scenario: Scenario }
const KEY = `one-runway:shift:${CODE}`, STORE = 'shifts';

export const about = (): About | null => {
  try { const a = JSON.parse(localStorage.getItem(KEY) ?? 'null', (_, v: unknown) => (v === '∞' ? Infinity : v)) as About | null; return a && [a.at, a.clock, a.score, a.stats?.landed, a.stats?.departed, a.scenario?.start].every(Number.isFinite) ? a : null; } catch { return null; }
};
const open = (): Promise<IDBDatabase> => new Promise((yes, no) => { const r = indexedDB.open('one-runway', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function store<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((yes, no) => { const t = db.transaction(STORE, mode), r = what(t.objectStore(STORE)); t.oncomplete = () => yes(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
}

/** The open shift is kept, while it runs; the others are over in minutes. */
export const keeps = (w: World): boolean => w.scenario.id === 'open-shift' && !w.over;
export async function keep(w: World): Promise<boolean> {
  if (!keeps(w)) return false;
  const a: About = { at: Date.now(), clock: w.clock, score: w.score, stats: w.stats, scenario: w.scenario };
  try {
    const s = snapshot(w), words = JSON.stringify(a, (_, v: unknown) => (v === Infinity ? '∞' : v));
    await store('readwrite', (o) => o.put({ at: a.at, s }, CODE)); localStorage.setItem(KEY, words); return true;
  } catch (e) { console.warn('The shift could not be saved', e); return false; }
}
export async function forget(): Promise<void> { try { localStorage.removeItem(KEY); await store('readwrite', (o) => o.delete(CODE)); } catch { /* nothing kept, nothing to forget */ } }
/** The very same moment, or null when only the hour and the score can be had back. */
export async function wake(a: About): Promise<World | null> {
  try { const k = (await store('readonly', (o) => o.get(CODE))) as { at: number; s: Snapshot } | undefined; return k && k.at >= a.at ? restore(k.s) : null; } catch (e) { console.warn('The saved shift could not be read', e); return null; }
}
