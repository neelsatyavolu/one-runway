// Fetches and unpacks San Francisco's buildings away from the page.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { unpackStructures } from './structuresFile.ts';
self.onmessage = async (m: MessageEvent<string>) => {
  try {
    const reply = await fetch(m.data); if (!reply.ok || !reply.body) throw new Error(`${reply.status}`); await MeshoptDecoder.ready;
    const tiles = unpackStructures(await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), MeshoptDecoder);
    postMessage(tiles, { transfer: tiles.flatMap((t) => [t.position.buffer, t.normal.buffer, t.index.buffer, ...(t.uv ? [t.uv.buffer] : [])]) });
  } catch (e) { postMessage(String(e)); }
};
