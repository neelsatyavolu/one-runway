// node tools/shot.mjs <url or file> <out.png> [width] [height] [waitMs]
import { chromium } from 'playwright';
import { resolve } from 'node:path';
const [, , target, out, w = '1600', h = '900', wait = '500'] = process.argv;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
  await page.goto(/^https?:/.test(target) ? target : 'file://' + resolve(target), { timeout: 20000 });
  await page.waitForTimeout(+wait);
  if (process.env.EVAL) { const r = await page.evaluate(process.env.EVAL); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); await page.waitForTimeout(+(process.env.THEN ?? 700)); }
  if (process.env.KEYS) for (const k of process.env.KEYS.split(' ')) { await page.keyboard.press(k); await page.waitForTimeout(150); }
  await page.screenshot({ path: out, timeout: 20000 });
} finally { await browser.close(); }
