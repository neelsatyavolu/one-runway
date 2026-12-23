// Clicks inbound planes on their strip, their tag, the ribbon and the plane itself: each time the camera must go to it.
import { chromium } from 'playwright';
const shots = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
await Promise.all([[1440, 900], [1000, 760], [390, 844]].map(async ([width, height]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => check('no errors', false, e.message));
  await p.goto('http://localhost:5199/?shift=bay-breeze&test&quality=low'); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.waitForTimeout(800); await p.evaluate('one.skip(330)'); await p.waitForTimeout(700);
  const reset = async () => { await p.evaluate("one.game.select(null);one.view.setCamera('field')"); await p.waitForTimeout(2300); };
  const seen = async (how, id) => { await p.waitForTimeout(2600); const s = await p.evaluate(`({m:one.view.mode,w:one.view.cameras.plane,sel:one.game.selected,s:one.view.spot('${id}')})`); check(`${width} ${how}`, s.m === 'follow' && s.w === id && s.sel === id && s.s.on && s.s.size > 60, JSON.stringify(s)); };
  const air = `one.game.world.planes.filter(p=>p.arrival&&['pattern','final'].includes(p.phase)).map(p=>p.id)`;
  for (const [how, sel, dbl] of [['strip', '.strip', 0], ['strip twice', '.strip', 1], ['tag', '.tag', 0], ['tag twice', '.tag', 1], ['ribbon', '#hud .ribbon [data-plane]', 0]]) {
    await reset();
    const hit = await p.evaluate(`(()=>{const ids=${air};for(const e of document.querySelectorAll('${sel}')){if(!ids.includes(e.dataset.plane))continue;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(r.width&&e.contains(document.elementFromPoint(x,y)))return[x,y,e.dataset.plane]}return null})()`);
    if (!hit) { console.log('none to click:', width, how); continue; }
    if (dbl) await p.mouse.dblclick(hit[0], hit[1], { delay: 40 }); else await p.mouse.click(hit[0], hit[1]);
    await seen(how, hit[2]); if (shots && how === 'strip') await p.screenshot({ path: `${shots}/inbound-${width}.png` });
  }
  for (const dbl of [0, 1]) { // the plane itself, from beside the runway end
    await reset(); const id = (await p.evaluate(air))[0]; await p.evaluate(`one.view.setCamera('follow','${id}')`); await p.waitForTimeout(1300);
    await p.evaluate('one.view.recall({...one.view.kept,far:260})'); await p.waitForTimeout(1200);
    const s = await p.evaluate(`one.view.spot('${id}')`), got = s && await p.evaluate(`one.view.pick(${s.x},${s.y})`); if (got !== id) { console.log('plane out of reach:', width); continue; }
    if (dbl) await p.mouse.dblclick(s.x, s.y, { delay: 40 }); else await p.mouse.click(s.x, s.y); await seen(dbl ? 'plane twice' : 'plane', id);
  }
  // a plane on the ground is chosen without moving the view
  await reset(); const g = await p.evaluate(`(()=>{const w=one.game.world;for(const e of document.querySelectorAll('.strip,.tag')){const q=w.plane(e.dataset.plane);if(!q||q.arrival)continue;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(r.width&&e.contains(document.elementFromPoint(x,y)))return[x,y]}return null})()`);
  if (g) { await p.mouse.click(g[0], g[1]); await p.waitForTimeout(500); check(`${width} ground plane: view stays`, (await p.evaluate('one.view.mode')) === 'field' && !!(await p.evaluate('one.game.selected'))); }
  await p.close();
}));
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
