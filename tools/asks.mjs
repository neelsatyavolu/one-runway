// The request chip, the points that rise, the card, the results and the title, in three sizes: node tools/asks.mjs <out dir> [san|sfo]
import { chromium } from 'playwright';
const [out = '/tmp', a = 'sfo'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([[1440, 900], [1000, 760], [390, 844]].map(async ([width, height]) => {
  const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500 }); p.on('pageerror', (e) => console.log('ERR', width, e.message));
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${a === 'sfo' ? 'sfo-rush' : 'bay-breeze'}&test&quality=high`); await p.waitForFunction('window.one?.game && !one.game.demo && one.view.scene', null, { timeout: 60000 });
  const shot = (n) => p.screenshot({ path: `${out}/asks-${a}-${width}-${n}.png` }), ok = async (what, code) => console.log(await p.evaluate(code) ? 'ok  ' : 'FAIL', width, what);
  await p.evaluate(`{const g=one.game,w=g.world;for(let i=0;i<20*500&&!w.requests.now;i++)w.step()}`); await p.waitForTimeout(1500); await shot('ask');
  await ok('a request comes up and is shown', `!!one.game.world.requests.now&&!!document.querySelector('.ask')?.offsetWidth`);
  await ok('it lies inside the window', `(()=>{const r=document.querySelector('.ask').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()`);
  await ok('it covers no other panel', `(()=>{const r=document.querySelector('.ask').getBoundingClientRect();return [...document.querySelectorAll('.board .group:not([hidden]), .board > button, .top, .mini, .views button')].filter(e=>e.offsetHeight).every(e=>{const q=e.getBoundingClientRect();return q.right<=r.left||q.left>=r.right||q.bottom<=r.top||q.top>=r.bottom})})()`);
  if (width < 500) await p.tap(".ask"); else await p.click('.ask'); await p.waitForTimeout(900); await ok('pressing it opens that plane', 'one.game.selected===one.game.world.requests.now?.plane&&document.querySelector(".card .asked").textContent.length>10'); await shot('card');
  await p.evaluate(`{const g=one.game,w=g.world;g.select(null);const q=w.planes.find(q=>one.view.spot(q.id)?.on);if(q)w.note('departed',[q.id],q.id+' away',100)}`); await p.waitForTimeout(500); await ok('points rise from the plane', '!!document.querySelector(".rising")'); await shot('rise');
  await p.waitForTimeout(2300); await ok('and are gone again', '!document.querySelector(".rising")');
  await p.evaluate(`{const w=one.game.world;w.over='done'}`); await p.waitForSelector('.results'); await p.waitForTimeout(400); await shot('results');
  await p.click('text=Back to shifts'); await p.waitForSelector('.title'); await p.waitForTimeout(1200); await ok('the title tells the career', `/movement/.test(document.querySelector('.career')?.textContent??'')`); await shot('title');
})); await b.close();
