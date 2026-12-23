// The title screen at three widths. node tools/title.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([1440, 1000, 390].map(async (w) => { const p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message)); await p.goto('http://localhost:5199/'); await p.waitForSelector('.title', { timeout: 40000 }); await p.waitForTimeout(5000); await p.screenshot({ path: `shots/title-${w}.png` }); }));
await b.close();
