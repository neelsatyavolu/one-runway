// Unpacks San Francisco's buildings away from the page.
import { unpackStructures } from './structuresFile.ts';
self.onmessage = async (m: MessageEvent<ArrayBuffer>) => {
  try {
    const tiles = unpackStructures(await new Response(new Blob([m.data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    postMessage(tiles, { transfer: tiles.flatMap((t) => [t.position.buffer, t.normal.buffer, t.index.buffer, ...(t.uv ? [t.uv.buffer] : [])]) });
  } catch (e) { postMessage(String(e)); }
};
