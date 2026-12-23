// Pictures of the interface in the moments that matter, at several widths. node tools/ui.mjs [width ...]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const widths = process.argv.slice(2).map(Number); const W = widths.length ? widths : [1440];
await Promise.all(W.map(async (w) => {
  const p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto('http://localhost:5199/?shift=bay-breeze&test&quality=low'); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.evaluate('one.skip(170);one.skip(30,false)'); await p.waitForTimeout(1200);
  const pick = (phase) => p.evaluate(`(()=>{const q=one.game.world.planes.find(p=>${phase});if(q)one.game.select(q.id);return q?.id})()`), shot = (n) => p.screenshot({ path: `shots/ui-${w}-${n}.png` });
  await shot('tower');
  for (let i = 0; i < 80 && !(await pick("p.phase==='ready'")); i++) await p.evaluate('one.skip(3,false)');
  await p.evaluate("one.view.setCamera(one.game.plane?.stand>'1' && one.game.plane.stand.length===3?'t1':'t2')"); await p.evaluate("one.game.run('taxi')"); await p.waitForTimeout(1500); await shot('routes');
  await p.evaluate("one.view.setCamera('overhead')"); await pick("p.phase==='holding'"); await p.waitForTimeout(1400); await shot('hold');
  await pick("p.phase==='final'||p.phase==='pattern'"); await p.evaluate("one.view.setCamera('runway')"); await p.waitForTimeout(1400); await shot('final');
}));
await b.close();
