// The view buttons as a player meets them, one shift after another, with the interface. node tools/tour.mjs [w] [h] -> shots/tour.jpg inputs
import { chromium } from 'playwright';
const [w = 1440, h = 900] = process.argv.slice(2).map(Number), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const PLAN = [['bay-breeze', 'tower'], ['bay-breeze', 't2'], ['marine-layer', 'runway'], ['last-call', 't1'], ['last-call', 'tower'], ['first-light', 'follow'], ['turnaround', 'overhead'], ['first-light', 't1']];
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('pageerror', e.message)); let last = '';
for (const [i, [shift, view]] of PLAN.entries()) {
  if (shift !== last) { await p.goto(`http://localhost:5199/?shift=${shift}&test`); await p.waitForFunction('window.one?.game && window.one.view', null, { timeout: 40000 }); await p.evaluate('one.skip(150)'); last = shift; }
  await p.evaluate(`(()=>{const q=one.game.world.planes.find(p=>p.phase==='final'||p.phase==='rollout'||p.phase==='taxiOut');if('${view}'==='follow')one.game.select(q.id);one.view.setCamera('${view}',q?.id)})()`); await p.waitForTimeout(1800); await p.screenshot({ path: `shots/tour-${i}.png` });
}
await b.close();
