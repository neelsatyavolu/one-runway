import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5199/'); await p.waitForSelector('.shifts', { timeout: 40000 }); await p.waitForTimeout(2500); await p.screenshot({ path: 'shots/title.png' });
await p.locator('.shift').first().click(); await p.waitForTimeout(1500); await p.screenshot({ path: 'shots/lesson1.png' });
await p.keyboard.press('.'); await p.keyboard.press('.'); await p.waitForTimeout(9000); await p.keyboard.press('Tab'); await p.waitForTimeout(4000); await p.screenshot({ path: 'shots/lesson2.png' });
await p.keyboard.press(' '); await p.waitForTimeout(600); await p.screenshot({ path: 'shots/pause.png' }); await b.close();
