// Choosing a plane by clicking it, wherever it was clicked: on the airport, its tag, a row in the list, a minimap or the ribbon.
import type { Game } from '../game.ts';

/** Opens its card. The camera stays where it is: only Follow, or its row in the list, moves it. */
export function choose(game: Game, id: string): void { game.select(id); settle(); }
/** A tag gives way to the card, so the second half of a double-click lands on whatever was under it. */
export const settling = (): boolean => performance.now() - chosen < 450;
/** The same for a button on the card, which goes away as it is pressed. */
export const settle = (): void => { chosen = performance.now(); };
let chosen = -Infinity;
