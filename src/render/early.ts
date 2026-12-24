import { stamped } from '../stamp.ts';
/** The largest files are asked for by a line in index.html, before this script has even arrived. Each is handed over once. */
const early = (globalThis as { early?: Record<string, Promise<Response>> }).early ?? {};
export function get(url: string): Promise<Response> { const begun = early[url]; delete early[url]; return begun ? begun.catch(() => fetch(stamped(url))) : fetch(stamped(url)); }
/** Fetches a packed file and has a worker of its own unpack it, away from the page. */
export async function unpacked<T extends object>(w: Worker, url: string): Promise<T> {
  try {
    const reply = await get(url); if (!reply.ok) throw new Error(`${url}: ${reply.status}`); const file = await reply.arrayBuffer();
    return await new Promise<T>((done, fail) => {
      w.onmessage = (m: MessageEvent<T | string>) => { if (typeof m.data === 'string') fail(new Error(m.data)); else done(m.data); };
      w.onerror = (e) => fail(new Error(e.message)); w.postMessage(file, [file]);
    });
  } finally { w.terminate(); }
}
