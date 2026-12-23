// What the first screen downloads, and how long until it can be played. node tools/load.mjs [url]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), got = {}; let total = 0;
p.on('response', async (r) => { const n = (await r.body().catch(() => Buffer.alloc(0))).length, k = new URL(r.url()).pathname.split('/').slice(1, 3).join('/'); got[k] = (got[k] ?? 0) + n; total += n; });
const t = Date.now(); await p.goto(process.argv[2] ?? 'http://localhost:5211/'); await p.waitForSelector('.title', { timeout: 60000 }); const ready = Date.now() - t; await p.waitForTimeout(6000);
console.log('ready', ready, 'ms, total', (total / 1e6).toFixed(1), 'MB'); console.log(Object.entries(got).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${(v / 1e6).toFixed(2)} ${k}`).join('\n')); await b.close();
