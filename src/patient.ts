import { stamped } from './stamp.ts';
/** Downloads that do not wait for ever. When nothing at all has arrived for a while, on any of them, whatever is still missing is asked for again; so is a file the server could not give just then. */
const QUIET = 10, TRIES = 4; // seconds, and the last try waits as long as it takes
let arrivals = 0;
const pause = (ms: number) => new Promise<void>((go) => { setTimeout(go, ms); });

async function read(asked: Promise<Response>, size: number): Promise<Response> {
  const r = await asked; arrivals++; if (!r.ok || !r.body) return r;
  const parts: BlobPart[] = [], from = r.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; arrivals++; got += value.byteLength; parts.push(value); }
  if (size && got !== size) throw new Error('the file of another release');
  const type = r.headers.get('content-type') ?? ''; return new Response(new Blob(parts, { type }), { headers: { 'content-type': type } });
}
/** Counts seconds in which nothing came. A sleeping tab counts none. */
function silence(second: number): { over: Promise<never>; stop: () => void } {
  let seen = arrivals, still = 0, timer: ReturnType<typeof setInterval>;
  const over = new Promise<never>((_, fail) => { timer = setInterval(() => { if (arrivals !== seen) { seen = arrivals; still = 0; } else if (++still >= QUIET) fail(new Error('nothing came')); }, second); });
  return { over, stop: () => clearInterval(timer) };
}
/** The whole file at `url`. `begun`: a request already under way. */
export async function whole(url: string, begun?: Promise<Response>, second = 1000): Promise<Response> {
  const address = stamped(url), size = Number(/\?v=\w+\.(\d+)$/.exec(address)?.[1] ?? 0);
  for (let n = 1; ; n++) {
    const last = n === TRIES, gone = new AbortController(), quiet = silence(second);
    try {
      const file = read(n === 1 && begun ? begun : fetch(address, { signal: gone.signal, cache: n === 1 ? 'default' : 'reload' }), last ? 0 : size); // a browser remembers a missing file too, so it asks past its memory file.catch(() => {});
      const r = await (last ? file : Promise.race([file, quiet.over])); if (r.ok || last) return r;
    } catch (e) { if (last) throw e; gone.abort(); } finally { quiet.stop(); }
    await pause(second * n);
  }
}
