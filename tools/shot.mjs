// node tools/shot.mjs <url or file> <out.png> [width] [height] [waitMs]
import { chromium } from 'playwright';
import { resolve } from 'node:path';
const [, , target, out, w = '1600', h = '900', wait = '500'] = process.argv;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
  await page.goto(/^https?:/.test(target) ? target : 'file://' + resolve(target), { timeout: 20000 });
  await page.waitForTimeout(+wait);
  await page.screenshot({ path: out, timeout: 20000 });
} finally { await browser.close(); }
