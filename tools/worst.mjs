// A computer with no graphics card: the picture is drawn by the processor. Does the game step down far enough to be played? node tools/worst.mjs [quality]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), q = process.argv[2];
p.on('pageerror', (e) => console.log('pageerror', e.message)); const t = Date.now();
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?test&shift=bay-breeze${q ? '&quality=' + q : ''}`); await p.waitForFunction('window.one?.game', null, { timeout: 110000 }); console.log('opens after', Date.now() - t, 'ms');
for (let i = 0; i < 6; i++) { const r = await p.evaluate(() => new Promise((k) => { let n = 0; const s = performance.now(), f = () => { n++; if (performance.now() - s > 5000) k(n / (performance.now() - s) * 1000); else requestAnimationFrame(f); }; requestAnimationFrame(f); })); console.log(`${(i + 1) * 5} s: ${r.toFixed(1)} fps, step ${await p.evaluate('one.view.rung')}, ratio ${await p.evaluate('one.view.renderer.getPixelRatio()')}`); }
await b.close();
