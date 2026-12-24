// How far a player has come: a grade for each shift, and a career counted in movements. Nothing is locked behind either.
import { h } from './dom.ts';

/** Shares of the target at which each lamp of a shift lights up. */
const GRADES = [0.7, 1, 1.3] as const;
export const grade = (score: number, target: number): number => GRADES.filter((g) => score >= target * g).length;
/** Points still wanting for the next lamp; null when all are lit. */
export const wanting = (score: number, target: number): number | null => { const g = GRADES[grade(score, target)]; return g === undefined ? null : Math.ceil(target * g - score); };
/** Three approach lamps, as many lit as were earned. */
export const lamps = (score: number, target: number): HTMLElement => { const n = grade(score, target); return h('span.lamps', { role: 'img', 'aria-label': `${n} of 3 lamps` }, ...GRADES.map((_, i) => h(i < n ? 'i.lit' : 'i'))); };

const RANKS = [[0, 'Trainee'], [50, 'Ground controller'], [200, 'Local controller'], [500, 'Certified controller'], [1200, 'Controller in charge'], [3000, 'Tower manager']] as const;
export interface Rank { name: string; next: string | null; left: number }
/** What so many landings and takeoffs make of you. */
export function rankOf(moves: number): Rank {
  const i = RANKS.findLastIndex(([n]) => moves >= n), next = RANKS[i + 1];
  return { name: RANKS[i]![1], next: next?.[1] ?? null, left: next ? next[0] - moves : 0 };
}
export const career = (moves: number): string => { const r = rankOf(moves); return `${r.name}. ${moves} movement${moves === 1 ? '' : 's'}${r.next ? `, ${r.left} to ${r.next.toLowerCase()}` : ''}.`; };
