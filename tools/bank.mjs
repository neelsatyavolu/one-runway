// Ends an open shift from the pause sheet: after a while, and at once. The score is kept and nothing runs on. -> shots/bank.png
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const secs of [400, 0]) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
  await p.goto('http://localhost:5199/?test&quality=low'); await p.waitForSelector('.shift', { timeout: 40000 }); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: /Open Shift/ }).click(); await p.locator('.openshift button.main, button:has-text("Begin"), button:has-text("Start shift"), .cmd.main').first().click(); await p.waitForTimeout(500);
  if (secs) await p.evaluate((n) => { for (let i = 0; i < n * 20; i++) one.game.world.step(); }, secs); await p.waitForTimeout(secs ? 1500 : 50);
  await p.getByRole('button', { name: 'Pause' }).click(); await p.getByRole('button', { name: 'End shift' }).click(); await p.waitForSelector('.results');
  const read = () => p.evaluate(() => ({ time: one.game.world.time.toFixed(1), over: one.game.world.over, watch: [...document.querySelectorAll('.results button')].some((e) => e.textContent === 'Watch the shift'), title: document.querySelector('.results h2').textContent }));
  const a = await read(); await p.waitForTimeout(1200); const c = await read(); if (secs) await p.screenshot({ path: 'shots/bank.png' });
  console.log(secs, a.time === c.time && c.over === 'done' ? 'ok, stopped' : 'STILL RUNNING', JSON.stringify(c), 'errors', bad);
}
await b.close();
