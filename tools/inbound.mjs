// Clicks inbound planes on their strip, their tag, the ribbon and the plane itself: the card opens and the camera stays.
// Then Follow, and back: by the button, by closing the card, by clicking away. A drag while following stays where it is.
import { chromium } from 'playwright';
const shots = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
await Promise.all([[1440, 900], [1000, 760], [390, 844]].map(async ([width, height]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => check('no errors', false, e.message));
  await p.goto('http://localhost:5199/?shift=bay-breeze&test&quality=low'); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.waitForTimeout(800); await p.evaluate('one.skip(330)'); await p.waitForTimeout(700);
  const reset = async () => { await p.evaluate("one.game.select(null);one.view.setCamera('field')"); await p.waitForTimeout(1200); for (let i = 0; i < 20; i++) { const a = await pose(); await p.waitForTimeout(250); home = await pose(); if (a.every((v, k) => Math.abs(v - home[k]) < 1e-3)) return; } }; // until the view has come to rest
  const pose = () => p.evaluate('(()=>{const k=one.view.kept;return [k.x,k.y,k.z,k.far,k.yaw,k.tilt]})()'), same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < (i < 4 ? 3 : 0.02));
  let home; const seen = async (how, id) => { if (how.startsWith('strip')) { await p.waitForTimeout(2700); check(`${width} ${how}: follows`, await p.evaluate(`one.view.following==='${id}'&&!document.querySelector('.card').hidden`)); return; } await p.waitForTimeout(700); const s = await p.evaluate("({m:one.view.mode,sel:one.game.selected,card:!document.querySelector('.card').hidden})"); check(`${width} ${how}: card opens, view stays`, s.m !== 'follow' && s.sel === id && s.card && same(home, await pose()), JSON.stringify(s)); };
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
    await p.evaluate('one.game.speed=0;one.view.recall({...one.view.kept,far:260})'); await p.waitForTimeout(1600); home = await pose();
    const s = await p.evaluate(`one.view.spot('${id}')`), got = s && await p.evaluate(`one.view.pick(${s.x},${s.y})`); if (got !== id) { console.log('plane out of reach:', width); continue; }
    if (dbl) await p.mouse.dblclick(s.x, s.y, { delay: 40 }); else await p.mouse.click(s.x, s.y); await seen(dbl ? 'plane twice' : 'plane', id);
  }
  await p.evaluate('one.game.speed=1');
  for (const from of [{ 1440: 'field', 1000: 't1', 390: 'moved' }[width]]) for (const how of ['button', 'close', 'away', 'drag']) {
    await p.evaluate(`one.game.select(null);one.view.setCamera('${from === 'moved' ? 't2' : from}')`); await p.waitForTimeout(2700);
    if (from === 'moved') { await p.mouse.move(width * 0.6, 420); await p.mouse.down(); await p.mouse.move(width * 0.5, 450, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600); }
    const was = await pose(), mode = await p.evaluate('one.view.mode'), id = (await p.evaluate(air)).at(-1); if (!id) { console.log('nobody in the air', width, from, how); continue; }
    await p.evaluate(`one.game.select('${id}')`); await p.waitForTimeout(300); const f = p.locator('.card footer button').first(); await f.click(); await p.waitForTimeout(2800);
    const on = await p.evaluate(`one.view.following==='${id}'&&one.view.spot('${id}').on`), gone = !(await p.locator('.card').isVisible()); await p.evaluate(`one.game.select('${id}')`); await p.waitForTimeout(400); const label = await f.textContent();
    if (how === 'button') await f.click(); else if (how === 'close') await p.locator('.card .close').click(); else if (how === 'away') { const e = await p.evaluate(`(()=>{for(let y=innerHeight*.35;y<innerHeight*.75;y+=20)for(let x=innerWidth*.3;x<innerWidth-20;x+=25)if(document.elementFromPoint(x,y)===one.view.renderer.domElement&&!one.view.pick(x,y))return[x,y]})()`); if (!e) { console.log('nowhere to click', width); continue; } await p.mouse.click(...e); }
    else { const e = await p.evaluate(`(()=>{for(let y=innerHeight*.3;y<innerHeight*.75;y+=20)for(let x=innerWidth*.3;x<innerWidth-90;x+=25)if([[0,0],[-60,-30],[60,25],[60,-30],[-60,40]].every(([a,b])=>document.elementFromPoint(x+a,y+b)===one.view.renderer.domElement))return[x,y]})()`); if (!e) { console.log('no bare ground', width); continue; } await p.mouse.move(...e); await p.mouse.down(); await p.mouse.move(e[0] + 60, e[1] + 25, { steps: 8 }); await p.mouse.up(); }
    await p.waitForTimeout(3000); const now = await pose(), m = await p.evaluate('one.view.mode');
    check(`${width} from ${from}, ${how}`, on && gone && label === 'Stop following' && (how === 'drag' ? m === 'free' && !same(was, now) : m === mode && same(was, now)), `${on} ${label} ${mode}>${m} ${now.map((v, i) => (v - was[i]).toFixed(2))}`);
  }
  // a plane on the ground is chosen without moving the view
  await reset(); const g = await p.evaluate(`(()=>{const w=one.game.world;for(const e of document.querySelectorAll('.strip,.tag')){const q=w.plane(e.dataset.plane);if(!q||q.arrival)continue;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(r.width&&e.contains(document.elementFromPoint(x,y)))return[x,y]}return null})()`);
  if (g) { await p.mouse.click(g[0], g[1]); await p.waitForTimeout(500); check(`${width} ground plane: view stays`, (await p.evaluate('one.view.mode')) === 'field' && !!(await p.evaluate('one.game.selected'))); }
  await p.close();
}));
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
