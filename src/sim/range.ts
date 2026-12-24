// Which flights are so long that the plane leaves full of fuel and needs the longest runway.
import { isHeavy } from './aircraft.ts';
import type { Plane } from './plane.ts';

/** Where big jets also fly without a full load of fuel: the mainland and Hawaii. */
const NEAR = new Set(['Atlanta', 'Boston', 'Chicago', 'Dallas', 'Denver', 'Detroit', 'Honolulu', 'Houston', 'Kahului', 'Kona', 'Lihue', 'Los Angeles', 'New York', 'Newark', 'Orlando', 'Philadelphia', 'Washington']);
/** A big jet on its way over an ocean. At San Francisco these leave from 28L only, and nobody else does. */
export const longHaul = (p: Pick<Plane, 'type' | 'city' | 'arrival'>): boolean => !p.arrival && isHeavy(p.type.wake) && !!p.city && !NEAR.has(p.city);
