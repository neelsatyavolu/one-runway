import { Blocks, type Claim } from './blocks.ts';

/** Would these two, each on the ground it holds, meet nose to nose, so that one can only get on once the other has come the whole way out? */
export function headOn(a: Claim, b: Claim): boolean {
  const alone = new Blocks(); for (const c of [a, b]) for (const k of c.held) if (!alone.ownerOf(k)) alone.take(k, c.id);
  return !alone.safe([a, b]);
}

/** The part of a way that comes before the next runway to cross. What lies beyond is not kept: whoever lands there has to get off it first. */
export const beforeRunway = (way: readonly string[]): string[] => { const i = way.findIndex((b) => b.startsWith('x:')); return i < 0 ? [...way] : way.slice(0, i); };
