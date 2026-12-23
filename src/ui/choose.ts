// Choosing a plane by clicking it, wherever it was clicked: on the airport, its tag, its strip or the ribbon.
import type { Game } from '../game.ts';
import type { View } from '../view.ts';

const INBOUND: ReadonlySet<string> = new Set(['pattern', 'final', 'flare', 'goaround']);
/** Longer than a double-click. */
const SETTLE = 450;
let moved = -Infinity;

/** An arrival still in the air is far from the airport, so the camera goes to it. For the others it stays put. */
export function choose(game: Game, view: View, id: string): void {
  game.select(id);
  const p = game.plane;
  if (p?.arrival && INBOUND.has(p.phase)) { view.show(id); moved = performance.now(); }
}
/** The camera has only just left for a plane: the second half of a double-click now lands on whatever is under it. */
export const settling = (): boolean => performance.now() - moved < SETTLE;
