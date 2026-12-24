// Which work holds the page up while the airport opens: AIRPORT=ksfo node tools/loadcpu.mjs [quality] [slowdown]
import { chromium } from 'playwright';
const [q = 'low', slow = '8'] = process.argv.slice(2), sfo = /sfo/.test(process.env.AIRPORT ?? ''), port = process.env.PORT ?? 5199;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) }); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 400 }); await cdp.send('Profiler.start');
await p.addInitScript(() => { window.long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); });
await p.goto(`http://localhost:${port}/?test&quality=${q}${sfo ? '&airport=sfo' : '&airport=san'}`); await p.waitForFunction('window.one?.view?.renderer', null, { timeout: 50000 }); await p.waitForTimeout(3000);
const { profile: f } = await cdp.send('Profiler.stop'), node = new Map(f.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of f.nodes) for (const c of n.children ?? []) up.set(c, n.id);
const all = new Map(); f.samples.forEach((id, i) => { const t = f.timeDeltas[i] / 1000, seen = new Set(); for (let n = id; n; n = up.get(n)) { const c = node.get(n).callFrame, k = `${c.functionName || '(anonymous)'} ${c.url.split('/').pop().split('?')[0]}:${c.lineNumber + 1}`; if (seen.has(k)) continue; seen.add(k); all.set(k, (all.get(k) ?? 0) + t); } });
const long = await p.evaluate('long'); console.log('long tasks', JSON.stringify(long), 'sum', long.reduce((a, [, d]) => a + d, 0), 'ready', await p.evaluate('Math.round(performance.now())'));
console.log([...all].filter(([k]) => !/\((root|idle|program)\)/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 55).map(([k, t]) => `${t.toFixed(0).padStart(6)} ms ${k}`).join('\n')); await b.close();
