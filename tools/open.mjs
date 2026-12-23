// Sets up an open shift by hand on the title, plays into it, and ends it with three close calls. -> shots/open-*.png
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([[1440, 900], [390, 844]].map(async ([w, h]) => {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('pageerror', e.message)); await p.goto('http://localhost:5199/?test&quality=low'); await p.waitForSelector('.shift', { timeout: 40000 }); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: /Open Shift/ }).click(); await p.getByLabel('Traffic').selectOption('rush'); await p.getByLabel('Sky').selectOption('fog'); await p.getByLabel('Time of day').selectOption('night'); await p.screenshot({ path: `shots/open-${w}-a.png` });
  await p.getByRole('button', { name: 'Start', exact: true }).click(); await p.waitForTimeout(1200);
  console.log(w, await p.evaluate('JSON.stringify((({slot,fog,lives,target})=>({slot,fog,lives,target}))(one.game.world.scenario))'), await p.locator('.calls').textContent());
  await p.evaluate("one.game.world.warn('conflict',['A','B'],'A and B: too close on final',-80);one.game.world.warn('conflict',['A','C'],'A and C: near miss',-150)"); await p.waitForTimeout(600); await p.screenshot({ path: `shots/open-${w}-b.png` });
  await p.evaluate("one.game.world.warn('conflict',['B','C'],'B and C: near miss',-150)"); await p.waitForTimeout(900); await p.screenshot({ path: `shots/open-${w}-c.png` });
})); await b.close();
