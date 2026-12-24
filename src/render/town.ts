import type { Things } from './buildings.ts';
import type { CarParks } from './carParks.ts';
import { get } from './early.ts';
import type { Homes } from './homes.ts';
import type { Rails } from './viaducts.ts';
import type { Road } from './roads.ts';
import { unpackTown } from './townFile.ts';

/** The maps of an airport and what lies round it. */
export interface Town { things: Things; homes: Homes; lots: CarParks; roads: Road[]; streets: number[][]; hedges?: number[]; rails?: Rails }
export async function fetchTown(url: string): Promise<Town> {
  const r = await get(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return unpackTown(await new Response((await r.blob()).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) as unknown as Town;
}
