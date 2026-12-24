import { afterEach, expect, it, vi } from 'vitest';
import { whole } from '../src/patient.ts';
import { stamped } from '../src/stamp.ts';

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
it('goes past what the browser remembers when it asks again: a missing file is remembered for a year', async () => {
  const f = answers(() => new Response('', { status: 404 }), good); expect((await whole('/x', undefined, 2)).ok).toBe(true);
  const how = f.mock.calls.map((c) => (c as unknown as [string, RequestInit])[1].cache); expect(how).toEqual(['default', 'reload']);
});
it('does not take the file of an earlier release for the new one', async () => {
  const size = Number(/\.(\d+)$/.exec(stamped('/world/land.bin'))![1]), right = () => new Response(new Uint8Array(size)), old = () => new Response(new Uint8Array(size - 7));
  const f = answers(old, right); expect((await (await whole('/world/land.bin', undefined, 2)).arrayBuffer()).byteLength).toBe(size); expect(f).toHaveBeenCalledTimes(2);
  const g = answers(old); expect((await whole('/world/land.bin', undefined, 2)).ok).toBe(true); expect(g).toHaveBeenCalledTimes(4); // better than nothing
});
it('does not lose patience with a slow line, as long as something comes', async () => {
  const slow = () => new Response(new ReadableStream({ async start(c) { for (let i = 0; i < 12; i++) { await new Promise((go) => { setTimeout(go, 8); }); c.enqueue(new Uint8Array([i])); } c.close(); } }));
  const f = answers(slow); expect((await (await whole('/x', undefined, 4)).arrayBuffer()).byteLength).toBe(12); expect(f).toHaveBeenCalledTimes(1);
});
