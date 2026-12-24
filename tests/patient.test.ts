import { afterEach, expect, it, vi } from 'vitest';
import { whole } from '../src/patient.ts';

const never = () => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1])); } })); // a first byte, and no more
const good = () => new Response('all of it', { headers: { 'content-type': 'text/plain' } });
afterEach(() => { vi.unstubAllGlobals(); });
const answers = (...list: (() => Response | Promise<Response>)[]) => { const f = vi.fn(async () => (list.length > 1 ? list.shift()! : list[0]!)()); vi.stubGlobal('fetch', f); return f; };

it('hands over a file as it is', async () => {
  const f = answers(good), r = await whole('/x', undefined, 2); expect(await r.text()).toBe('all of it'); expect(r.headers.get('content-type')).toBe('text/plain'); expect(f).toHaveBeenCalledTimes(1);
});
it('asks again when a download falls silent, or one begun earlier does', async () => {
  const f = answers(never, good); expect(await (await whole('/x', undefined, 2)).text()).toBe('all of it'); expect(f).toHaveBeenCalledTimes(2);
  const g = answers(good); expect(await (await whole('/x', new Promise(() => {}), 2)).text()).toBe('all of it'); expect(g).toHaveBeenCalledTimes(1);
});
it('asks again after a refusal, and says so in the end', async () => {
  const f = answers(() => new Response('', { status: 503 }), good); expect((await whole('/x', undefined, 2)).ok).toBe(true); expect(f).toHaveBeenCalledTimes(2);
  answers(() => new Response('', { status: 404 })); expect((await whole('/x', undefined, 2)).status).toBe(404);
  answers(() => Promise.reject(new Error('offline'))); await expect(whole('/x', undefined, 2)).rejects.toThrow('offline');
});
it('does not lose patience with a slow line, as long as something comes', async () => {
  const slow = () => new Response(new ReadableStream({ async start(c) { for (let i = 0; i < 12; i++) { await new Promise((go) => { setTimeout(go, 8); }); c.enqueue(new Uint8Array([i])); } c.close(); } }));
  const f = answers(slow); expect((await (await whole('/x', undefined, 4)).arrayBuffer()).byteLength).toBe(12); expect(f).toHaveBeenCalledTimes(1);
});
