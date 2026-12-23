// Frame cost and a picture for each quality setting. node tools/quality.mjs [shift] -> shots/quality-*.png
import { chromium } from 'playwright';
const shift = process.argv[2] ?? 'bay-breeze', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const q of ['low', 'medium', 'high']) {
  const p = await b.newPage({ viewport: { width: 2560, height: 1440 } }); p.on('pageerror', (e) => console.log('pageerror', e.message)); const t0 = Date.now(); await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=${q}`); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); const load = Date.now() - t0; await p.evaluate('one.skip(240)');
  const out = {}; for (const v of ['tower', 't1', 'runway', 'overhead']) { await p.evaluate(`one.view.setCamera('${v}')`); await p.waitForTimeout(1300); if (v === 't1') await p.screenshot({ path: `shots/quality-${q}.png` });
    out[v] = await p.evaluate(`(()=>{const g=one.view.renderer.getContext(),px=new Uint8Array(4),n=40;const run=()=>{one.view.draw(one.game,1/60);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px)};for(let i=0;i<8;i++)run();const t=performance.now();for(let i=0;i<n;i++)run();return +((performance.now()-t)/n).toFixed(1)})()`); }
  console.log(q.padEnd(7), JSON.stringify(out), 'ms a frame; loaded in', load, 'ms'); await p.close();
}
await b.close();
