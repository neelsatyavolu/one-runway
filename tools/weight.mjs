// What a first visit downloads, and how much graphics memory its pictures take. node tools/weight.mjs [desktop|phone]   PORT for a build
import { chromium, devices } from 'playwright';
const phone = process.argv[2] === 'phone', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), c = await b.newContext(phone ? devices['iPhone 14'] : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(), got = [];
p.on('response', async (r) => { try { got.push([new URL(r.url()).pathname, (await r.body()).length]); } catch { /* a redirect */ } });
await p.addInitScript(() => {
  window.tex = []; const P = WebGL2RenderingContext.prototype;
  for (const n of ['texStorage2D', 'texStorage3D']) { const was = P[n]; P[n] = function (target, levels, format, w, h, d = 1) { const wide = { [this.RGBA16F]: 8, [this.R11F_G11F_B10F]: 4, [this.R8]: 1, [this.RG8]: 2 }[format] ?? 4; window.tex.push([(w * h * d * wide * (levels > 1 ? 4 / 3 : 1)) / 1e6, `${w}x${h}${d > 1 ? 'x' + d : ''}`]); return was.call(this, target, levels, format, w, h, d); }; }
});
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/`); await p.waitForSelector('.title', { timeout: 60000 }); await p.waitForTimeout(3000);
const sum = (a, k) => a.reduce((n, x) => n + x[k], 0), tex = await p.evaluate('tex');
console.log('downloads', (sum(got, 1) / 1e6).toFixed(1), 'MB uncompressed in', got.length, 'files'); for (const [n, s] of got.sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log((s / 1e6).toFixed(2).padStart(7), n);
console.log('pictures', sum(tex, 0).toFixed(0), 'MB on the card'); for (const [s, n] of tex.sort((a, b) => b[0] - a[0]).slice(0, 14)) console.log(s.toFixed(1).padStart(7), n); await b.close();
