// Which ways off the runway a landing plane can still make.
import { CONNECTORS, RUNWAY, direction } from './network.ts';
import type { Plane } from './plane.ts';
import type { World } from './world.ts';

/** `at`: where it leaves the centreline; `need`: the braking that takes, m/s2. */
export interface Exit { id: string; at: number; need: number }

/** Nearest first. */
export function openExits(world: World, p: Plane, brake: number): Exit[] {
  const d = direction(world.end);
  const onGround = p.phase === 'rollout';
  const from = onGround ? p.x : RUNWAY.thresholds[world.end] + d * 480;
  const v = onGround ? p.v : p.type.approach - world.headwind;
  return Object.values(CONNECTORS).flatMap((c) => {
    const e = c.exits[world.end];
    if (!e) return [];
    const run = (e.path[0]![0] - from) * d - (onGround ? 15 : 40);
    if (run < 5) return [];
    const need = (v * v - e.speed ** 2) / (2 * run);
    return need <= brake ? [{ id: c.id, at: e.path[0]![0], need }] : [];
  }).sort((a, b) => (a.at - b.at) * d);
}
