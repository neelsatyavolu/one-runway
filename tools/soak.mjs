// A long Open Shift in one page: do memory, graphics objects and the time to run and draw a frame level off? node tools/soak.mjs [hours] [quality]
import { chromium } from 'playwright';
const [hours = '6', quality = 'high'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] }), p = await b.newPage({ viewport: { width: 1200, height: 750 } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?test&shift=open-shift&quality=${quality}`); await p.waitForFunction('window.one?.game', null, { timeout: 60000 });
await p.evaluate('one.game.world.scenario = { ...one.game.world.scenario, lives: undefined }'); // it is the page that is tested, not the controller
const look = () => p.evaluate(`(()=>{gc();const v=one.view,r=v.renderer,w=one.game.world,gl=r.getContext(),px=new Uint8Array(4),end=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px),mid=(t)=>t.sort((x,y)=>x-y)[t.length>>1],sim=[],js=[],all=[];for(let i=0;i<30;i++){end();const t=performance.now();one.game.tick(1/60);const u=performance.now();v.draw(one.game,1/60);js.push(performance.now()-u);sim.push(u-t);end();all.push(performance.now()-t)}
  return {hour:(w.time/3600).toFixed(2),planes:w.planes.length,landed:w.score?.landed??w.landed,heap:(performance.memory.usedJSHeapSize/1e6).toFixed(0),...r.info.memory,sim:mid(sim).toFixed(2),draw:mid(js).toFixed(2),whole:mid(all).toFixed(2),dom:document.querySelectorAll('*').length,over:w.over}})()`);
console.log(JSON.stringify(await look()));
for (let h = 0; h < Number(hours) * 2; h++) { for (let k = 0; k < 6; k++) { await p.evaluate('one.skip(300)'); await p.waitForTimeout(250); } console.log(JSON.stringify(await look())); }
console.log('errors', bad); await b.close();
