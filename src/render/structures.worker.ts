// Unpacks San Francisco's buildings away from the page: first the broad parts, then, when it is given those too, all of them.
import { joinTiles, type StructureTile, unpackStructures } from './structuresFile.ts';
let broad: StructureTile[] | null = null;
self.onmessage = async (m: MessageEvent<ArrayBuffer>) => {
  try {
    const got = unpackStructures(await new Response(new Blob([m.data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const tiles = broad ? joinTiles(broad, got) : structuredClone(got); broad = got;
    postMessage(tiles, { transfer: tiles.flatMap((t) => [t.position.buffer, t.normal.buffer, t.index.buffer, ...(t.uv ? [t.uv.buffer] : [])]) });
  } catch (e) { postMessage(String(e)); }
};
