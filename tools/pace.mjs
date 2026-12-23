// Frame times and scene size, seen from each camera. Usage: node tools/pace.mjs [shift]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=metal', '--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?shift=${process.argv[2] ?? 'bay-breeze'}&test&quality=${process.argv[3] ?? 'high'}`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.waitForTimeout(2500);
await p.evaluate('one.skip(500)');
for (const m of ['tower', 't1', 't2', 'runway', 'overhead', 'follow']) {
  await p.evaluate(`one.game.select(one.game.world.planes[2].id);one.view.setCamera('${m}', one.game.selected)`); await p.waitForTimeout(1500);
  console.log(m, await p.evaluate(`new Promise((r) => { const t = [], r0 = one.view.renderer; let l = performance.now(); const f = (n) => { t.push(n - l); l = n; if (t.length < 150) requestAnimationFrame(f); else { t.sort((a, b) => a - b); r({ median: t[75].toFixed(1), slow: t[142].toFixed(1), calls: r0.info.render.calls, triangles: r0.info.render.triangles, textures: r0.info.memory.textures }); } }; requestAnimationFrame(f); })`));
}
await b.close();
