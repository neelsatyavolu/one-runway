// Triggers, one by one, the faults an outside review found, so they stay fixed. node tools/review.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
const open = async (w, h, shift, extra = '', touch = false) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch }), p = await c.newPage(); p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); }); await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=low${extra}`); await p.waitForFunction('window.one?.game && window.one.view', null, { timeout: 40000 }); await p.waitForTimeout(700); return p; };
const until = (p, test) => p.evaluate(`(()=>{for(let i=0;i<900;i++){const q=one.game.world.planes.find(p=>${test});if(q)return q.id;one.skip(1,false)}return null})()`);
const box = (p, s) => p.evaluate(`(()=>{const e=document.querySelector('${s}');if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return r.width?{x:r.x,y:r.y,r:r.right,b:r.bottom}:null})()`);
await Promise.all([
  (async () => { // far arrival, open menu, whole route, keyboard
    const p = await open(1000, 700, 'bay-breeze'); let id = await until(p, "p.phase==='pattern'||p.phase==='final'&&p.x>6000"); await p.evaluate(`one.game.speed=0;one.game.select('${id}');one.view.show('${id}')`); await p.waitForTimeout(1600);
    check('Show me finds a plane in the air', await p.evaluate(`one.view.spot('${id}').on`));
    await p.evaluate("one.view.setCamera('tower')"); id = await until(p, "p.phase==='final'&&!p.cleared"); await p.evaluate(`one.game.select('${id}');one.game.run('exit')`); await p.waitForTimeout(300);
    const open2 = await p.evaluate('!!one.game.menu'); await p.evaluate(`(()=>{const q=one.game.world.plane('${id}');for(let i=0;i<40;i++){one.skip(1,false);if(one.game.menu)continue}})()`); await p.waitForTimeout(400);
    check('commands stay away while a menu is open', await p.evaluate("!one.game.menu||document.querySelector('.card .cmds').hidden"), `menu ${open2}`);
    id = await until(p, "p.phase==='ready'&&p.delay<0"); await p.evaluate(`one.game.select('${id}');one.game.run('taxi')`); await p.waitForTimeout(500); await p.evaluate("document.querySelector('.whole').click()"); await p.waitForTimeout(1600);
    const out = await p.evaluate(`(()=>{const r=document.querySelector('.board').getBoundingClientRect(),q=one.view.onScreen(one.game.menu.items[one.game.menu.on].points);return q.filter(([x,y])=>x<r.right||x>innerWidth||y<50||y>innerHeight-76).length+'/'+q.length})()`); check('the whole route is in the open', out.startsWith('0/'), out);
    await p.keyboard.press('F6'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); const at = await p.evaluate('document.activeElement.textContent'), sel = await p.evaluate('one.game.selected'); check('F6 reaches the buttons, Tab stays among them', sel === id && at.length > 0, at); await p.keyboard.press('Escape'); check('Escape leaves them', await p.evaluate("document.activeElement===document.body") && (await p.evaluate('one.game.selected')) === id);
    await p.mouse.move(600, 640); await p.mouse.click(600, 640, { button: 'right' }); check('a right-click keeps the menu', await p.evaluate('!!one.game.menu'));
    const low = await p.evaluate(`(()=>{const C=one.view.cameras;let n=0;for(const [x,z] of [[1235,240],[1090,480],[200,250]]){for(let i=0;i<240;i++){C.recall({x,y:3,z:z+i*.6,far:14,yaw:1.57,tilt:.1,fov:45});C.update(one.game.world,1/60,one.view.height);const p=one.view.camera.position;for(const b of C.blocks){if(p.x<b.x0||p.x>b.x1||p.z<b.z0||p.z>b.z1||p.y>b.top-1.6)continue;let h=false;for(let a=0,j=b.p.length-1;a<b.p.length;j=a++){const[q,w]=b.p[a],[e,r]=b.p[j];if(w>p.z!==r>p.z&&p.x<(e-q)*(p.z-w)/(r-w)+q)h=!h}if(h){n++;break}}}}return n})()`); check('flying fast at a wall never enters it', low === 0, low);
  })(),
  (async () => { // lesson over the card, on a phone
    const p = await open(390, 844, 'first-light', '', true); const id = await until(p, "p.phase==='ready'&&p.delay<0"); await p.evaluate(`one.game.speed=0;one.game.select('${id}')`); await p.waitForTimeout(500); const c = await box(p, '.card'), k = await box(p, '.coach'); check('the lesson leaves the card free', !!c && (!k || k.b <= c.y), JSON.stringify(k));
    await p.evaluate('one.game.select(null)'); const cdp = await p.context().newCDPSession(p), t = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q }); await p.evaluate(`one.game.select('${id}')`);
    await t('touchStart', [{ x: 120, y: 350, id: 0 }]); await t('touchStart', [{ x: 120, y: 350, id: 0 }, { x: 300, y: 380, id: 1 }]); for (let i = 1; i < 9; i++) await t('touchMove', [{ x: 120 - i * 5, y: 350, id: 0 }, { x: 300, y: 380, id: 1 }]); await t('touchEnd', [{ x: 80, y: 350, id: 0 }]); await t('touchEnd', []); await p.waitForTimeout(200); check('a pinch chooses nothing', (await p.evaluate('one.game.selected')) === id);
  })(),
  (async () => { // a phone on its side
    const p = await open(844, 390, 'bay-breeze', '', true); const id = await until(p, "p.phase==='ready'&&p.delay<0"); await p.evaluate(`one.game.speed=0;one.game.select('${id}');one.game.run('taxi')`); await p.waitForTimeout(700); const c = await box(p, '.card'), r = await box(p, '.ribbon'); check('sideways, the card ends above the runway strip', c.b <= r.y + 1 && c.y >= 40, JSON.stringify(c)); await p.locator('.card .menu > button').last().click(); await p.waitForTimeout(200); check('and its last route can be reached', await p.evaluate(`one.game.world.plane('${id}').routed`)); await p.screenshot({ path: 'shots/sideways.png' });
  })(),
  (async () => { // the plain map
    const p = await open(390, 667, 'bay-breeze', '&flat'); const id = await until(p, "p.phase==='ready'&&p.delay<0"); await p.evaluate('one.game.speed=0'); await p.waitForTimeout(250); await p.evaluate(`one.view.show('${id}')`); await p.waitForTimeout(200); const s = await p.evaluate(`one.view.spot('${id}')`); check('plain map: Show me lands in sight', s.on && Math.abs(s.x - 195) < 3, `${s.x | 0},${s.y | 0}`);
    await p.evaluate(`one.game.select('${id}');one.game.run('taxi')`); await p.waitForTimeout(300); await p.evaluate("document.querySelector('.whole').click()"); await p.waitForTimeout(200); const c = await box(p, '.card'); const n = await p.evaluate(`one.view.onScreen(one.game.menu.items[0].points).filter(([x,y])=>x<0||x>390||y<80||y>${c.y}).length`); check('plain map: the whole route fits', n === 0, n);
  })(),
]);
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
