// Cuts the painted lines away from the page, so nothing stumbles over it.
import { unpackPaint } from './paintFile.ts';
self.onmessage = async (m: MessageEvent<ArrayBuffer>) => {
  try {
    const mesh = unpackPaint(await new Response(new Blob([m.data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    postMessage(mesh, { transfer: [mesh.corners.buffer, mesh.out.buffer, mesh.index.buffer] });
  } catch (e) { postMessage(String(e)); }
};
