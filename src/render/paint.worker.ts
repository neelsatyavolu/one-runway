// Fetches and cuts the painted lines away from the page, so nothing stumbles over it.
import { unpackPaint } from './paintFile.ts';
self.onmessage = async (m: MessageEvent<string>) => {
  try {
    const reply = await fetch(m.data); if (!reply.ok || !reply.body) throw new Error(`${reply.status}`);
    const mesh = unpackPaint(await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    postMessage(mesh, { transfer: [mesh.corners.buffer, mesh.index.buffer] });
  } catch (e) { postMessage(String(e)); }
};
