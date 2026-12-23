// Moves the camera the way a person would: drag, right-drag, wheel, double-click, keys and two fingers.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true }), p = await ctx.newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.goto('http://localhost:5199/?shift=bay-breeze&test&quality=low'); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.evaluate('one.game.speed=0'); await p.waitForTimeout(1500);
const at = () => p.evaluate('(()=>{const c=one.view.cameras,k=c.kept,e=one.view.camera.position;return {mode:c.mode,x:k.x,z:k.z,far:k.far,yaw:k.yaw,tilt:k.tilt,ex:e.x,ey:e.y,ez:e.z}})()');
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
const set = async (m) => { await p.evaluate(`one.view.setCamera('${m}')`); await p.waitForTimeout(2700); };
for (const m of ['field', 'tower', 't1', 't2', 'runway', 'overhead']) {
  await set(m); const a = await at();
  await p.mouse.move(700, 480); await p.mouse.down(); await p.mouse.move(560, 470, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(500); const c = await at();
  const moved = Math.hypot(c.x - a.x, c.z - a.z); check(`${m}: drag pans`, moved > a.far * 0.02 && moved < a.far * 1.2 && Math.abs(c.yaw - a.yaw) < 1e-3, `${moved.toFixed(0)} m at ${a.far.toFixed(0)} m`);
  await p.mouse.move(700, 480); await p.mouse.down({ button: 'right' }); await p.mouse.move(800, 480, { steps: 8 }); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(500); const d = await at();
  check(`${m}: right-drag turns`, Math.abs(d.yaw - c.yaw) > 0.3 && Math.abs(d.x - c.x) < 1);
  await p.mouse.move(700, 480); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(16); } await p.waitForTimeout(600); const e = await at();
  check(`${m}: wheel zooms in`, e.far < d.far * 0.5 && e.mode === 'free', `${d.far.toFixed(0)} to ${e.far.toFixed(0)}`);
}
// over a name tag: drags and the wheel still move the view, a drag does not choose, a click does
{ const tag = async () => p.evaluate(`(()=>{const t=[...document.querySelectorAll('.tag')].find(e=>{if(e.hidden)return false;const r=e.getBoundingClientRect();return r.top>150&&r.bottom<700&&r.left>420&&r.right<1300&&document.elementFromPoint(r.x+r.width/2,r.y+12)?.closest('.tag')===e});if(!t)return null;const r=t.getBoundingClientRect();return [r.x+r.width/2,r.y+12,t.dataset.plane]})()`);
  await set('runway'); let t = await tag(); let a = await at(); await p.mouse.move(t[0], t[1]); await p.mouse.down(); await p.mouse.move(t[0] + 90, t[1] + 6, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500); let c = await at(); check('tag: drag pans and does not choose', Math.hypot(c.x - a.x, c.z - a.z) > 5 && !(await p.evaluate('one.game.selected')));
  t = await tag(); a = c; await p.mouse.move(t[0], t[1]); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(16); } await p.waitForTimeout(500); c = await at(); check('tag: wheel zooms', c.far < a.far * 0.6);
  await set('runway'); t = await tag(); await p.mouse.click(t[0], t[1]); await p.waitForTimeout(200); check('tag: click chooses', (await p.evaluate('one.game.selected')) === t[2]); await p.evaluate('one.game.select(null)'); }
// from the map to each gate in one move
await set('overhead'); let worst = 0;
for (const [x, z] of [[1526, 257], [955, 257], [443, 296], [64, 539], [1659, -365]]) {
  await set('overhead'); const s = await p.evaluate(`(()=>{const c=one.view.camera,v=c.position.clone().set(${x},0,${z}).project(c);return [(v.x*.5+.5)*innerWidth,(.5-v.y*.5)*innerHeight]})()`);
  if (s[0] < 0 || s[0] > 1440 || s[1] < 50 || s[1] > 760) { console.log('off screen', x, z, s.map(Math.round)); continue; }
  await p.evaluate(`one.view.goTo(${s[0]},${s[1]})`); await p.waitForTimeout(1500); const a = await at(); worst = Math.max(worst, Math.hypot(a.x - x, a.z - z));
}
check('double-click reaches a gate', worst < 12, `${worst.toFixed(1)} m off`);
await set('t1'); let a = await at(); await p.keyboard.down('d'); await p.waitForTimeout(500); await p.keyboard.up('d'); await p.waitForTimeout(400); let c = await at(); check('D moves right', c.x < a.x - 15, `${(c.x - a.x).toFixed(0)} m`);
a = c; await p.keyboard.down('q'); await p.waitForTimeout(400); await p.keyboard.up('q'); await p.keyboard.down('f'); await p.waitForTimeout(400); await p.keyboard.up('f'); await p.waitForTimeout(400); c = await at(); check('Q turns, F backs away', Math.abs(c.yaw - a.yaw) > 0.2 && c.far > a.far * 1.2);
// two fingers
const cdp = await ctx.newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
await set('t1'); a = await at(); await touch('touchStart', [[600, 450], [800, 450]]); for (let i = 1; i <= 12; i++) { await touch('touchMove', [[600 - i * 10, 450], [800 + i * 10, 450]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(500); c = await at(); check('two fingers apart zoom in', c.far < a.far * 0.6, `${a.far.toFixed(0)} to ${c.far.toFixed(0)}`);
await set('t1'); a = await at(); await touch('touchStart', [[700, 450]]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [[700 - i * 12, 450]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(400); c = await at(); check('one finger pans', Math.hypot(c.x - a.x, c.z - a.z) > 8);
// sweep low over both terminals: the eye must never be in a building or underground
const low = await p.evaluate(`(async()=>{const v=one.view,C=v.cameras;let bad=0,n=0;for(let i=0;i<220;i++){C.recall({x:-60+i*7.5,y:3,z:330+Math.sin(i/9)*70,far:20+i%40,yaw:i*.21,tilt:.1,fov:45});for(let k=0;k<18;k++)v.cameras.update(one.game.world,.08,v.height);const p=v.camera.position;n++;const need=C.constructor&&window.__floor?0:0;if(p.y<1.6+need)bad++;for(const b of C.blocks){if(p.x<b.x0||p.x>b.x1||p.z<b.z0||p.z>b.z1||p.y>b.top)continue;let h=false;for(let a=0,j=b.p.length-1;a<b.p.length;j=a++){const[q,w]=b.p[a],[e,r]=b.p[j];if(w>p.z!==r>p.z&&p.x<(e-q)*(p.z-w)/(r-w)+q)h=!h}if(h){bad++;break}}}return{bad,n}})()`);
check('never inside a building', low.bad === 0, JSON.stringify(low));
await set('t1'); a = await at(); await touch('touchStart', [[600, 450], [800, 450]]); for (let i = 1; i <= 12; i++) { await touch('touchMove', [[600 + i * 10, 450 + i * 4], [800 + i * 10, 450 + i * 4]]); await p.waitForTimeout(16); } await touch('touchEnd', []); await p.waitForTimeout(500); c = await at(); check('two fingers together turn and tilt', Math.abs(c.yaw - a.yaw) > 0.2 && Math.abs(c.tilt - a.tilt) > 0.05 && Math.hypot(c.x - a.x, c.z - a.z) < 5, `${(c.yaw - a.yaw).toFixed(2)} ${(c.tilt - a.tilt).toFixed(2)}`);
// letting go of a plane: click it, then click away; the view stays, and is free to move
{ const id = await p.evaluate("one.game.world.planes.find(q=>q.arrival&&['pattern','final'].includes(q.phase)).id"); const pick = async () => { await p.evaluate(`document.querySelector('.strip[data-plane="${id}"]').click()`); await p.waitForTimeout(2800); };
  await pick(); check('a click on an inbound plane follows it', (await at()).mode === 'follow');
  const empty = await p.evaluate(`(()=>{for(let y=150;y<600;y+=30)for(let x=500;x<1050;x+=40)if(document.elementFromPoint(x,y)===one.view.renderer.domElement&&!one.view.pick(x,y))return[x,y]})()`); await p.mouse.click(...empty); await p.waitForTimeout(60); a = await at(); await p.waitForTimeout(900); c = await at();
  check('a click beside it lets go', c.mode === 'free' && !(await p.evaluate('one.game.selected')) && Math.hypot(c.ex - a.ex, c.ey - a.ey, c.ez - a.ez) < 6, `${c.mode} ${Math.hypot(c.ex - a.ex, c.ey - a.ey, c.ez - a.ez).toFixed(1)} m`);
  await p.mouse.move(700, 400); await p.mouse.down(); await p.mouse.move(560, 440, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(500); a = await at(); check('and then the view moves', Math.hypot(a.x - c.x, a.z - c.z) > 20);
  await pick(); await p.mouse.move(700, 300); await p.mouse.down(); await p.mouse.move(600, 330, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(300); check('a drag while following lets go too', (await at()).mode === 'free'); await p.evaluate('one.game.select(null)'); }
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
