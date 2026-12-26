// Pointing at a taxiway while a way is being chosen.
import { EDGES } from '../sim/network.ts';
import type { P2 } from '../sim/geom.ts';
import type { Game } from '../game.ts';
import type { View } from '../view.ts';

/** How far off a taxiway's line the pointer may be: metres on the ground (they are 23 wide), or pixels when it is far away. */
const METRES = 13, PIXELS = { mouse: 16, touch: 26 } as const;
const LINES: readonly { edge: number; a: P2; b: P2 }[] = EDGES.flatMap((e) => e.points.slice(1).map((b, i) => ({ edge: e.index, a: e.points[i]!, b })));
/** The place on a line from a to b nearest to a point. */
const along = (a: P2, b: P2, p: P2): P2 => { const x = b[0] - a[0], z = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))); return [a[0] + x * u, a[1] + z * u]; };
/** The taxiway under a point of the screen, unless another plane is there. */
export function taxiwayAt(game: Game, view: View, x: number, y: number, touch: boolean): number | null {
  if (game.menu?.kind !== 'routes') return null;
  const over = view.pick(x, y), at = view.under(x, y); if (!at || (over && over !== game.selected)) return null;
  let best = -1, d = Infinity, on: P2 = at;
  for (const l of LINES) { const q = along(l.a, l.b, at), k = Math.hypot(q[0] - at[0], q[1] - at[1]); if (k < d) { d = k; best = l.edge; on = q; } }
  if (best < 0) return null; if (d < METRES) return best;
  const s = view.onScreen([on])[0]; return s && Math.hypot(s[0] - x, s[1] - y) < PIXELS[touch ? 'touch' : 'mouse'] ? best : null;
}
