// Every shift twice, back to back in one page, drawing a little of each: do memory and GPU objects level off?
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.goto('http://localhost:5199/?test&quality=low'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 });
const look = async (n) => console.log(n, await p.evaluate(`(gc(), { heap: (performance.memory.usedJSHeapSize / 1e6).toFixed(0) + ' MB', ...one.view.renderer.info.memory, programs: one.view.renderer.info.programs.length, crafts: one.view.fleet.crafts.size, scene: one.view.scene.children.length, reachable: (() => { const s = new Set(); one.view.scene.traverse((o) => { if (o.geometry) s.add(o.geometry); }); for (const m of one.view.fleet.ready.values()) for (const g of [...m.low.values(), ...(m.high?.values() ?? [])]) s.add(g); return s.size; })() })`));
await look('title');
for (let n = 0; n < 12; n++) { const i = n % 6; // twice round: the second should add little
  await p.locator('.shift').nth(i).click(); await p.waitForTimeout(300);
  for (let k = 0; k < 8; k++) { await p.evaluate(`one.skip(${i === 1 ? 200 : 90})`); await p.waitForTimeout(150); }
  await look(`round ${n < 6 ? 1 : 2} shift ${i}`);
  // the shift may end by itself at any moment, so go by what is on the screen
  if (await p.evaluate('!one.game.world.over')) await p.keyboard.press('Space');
  await p.waitForTimeout(400);
  if (!(await p.locator('.shift').first().isVisible())) await p.getByRole('button', { name: /^(End shift|Back to shifts)$/ }).first().click();
  await p.waitForTimeout(300);
}
await look('title again'); console.log('errors', bad); await b.close();
