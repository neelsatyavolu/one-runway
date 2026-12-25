// Where a frame goes. node tools/bench.mjs frame [quality] | hitch [quality] [slowdown] | load [slowdown]; PORT for another server.
// frame: script time and graphics time by view. hitch: 40 s of play with camera moves, on a slowed processor. load: until the title and until play.
import { chromium } from 'playwright';
const [kind = 'frame', a = 'high', slow = '4'] = process.argv.slice(2), sfo = /sfo|atl/.test(process.env.AIRPORT ?? ''), url = `http://localhost:${process.env.PORT ?? 5199}/${sfo ? `?airport=${process.env.AIRPORT.slice(1)}` : ''}`; // AIRPORT=ksfo or katl
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); p.on('pageerror', (e) => console.log('pageerror', e.message));
const open = async (q) => { await p.goto(`${url}${sfo ? '&shift=sfo-golden-hour' : '?shift=bay-breeze'}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.waitForTimeout(1500); await p.evaluate('one.skip(400)'); };
if (kind === 'frame') {
  await open(a);
  for (const v of ['field', 'tower', 't1', 't2', 'runway', 'overhead', 'follow']) {
    await p.evaluate(`one.game.select(one.game.world.planes.find(q=>q.phase!=='gate')?.id??null);one.view.setCamera('${v}',one.game.selected)`); await p.waitForTimeout(2300);
    console.log(v.padEnd(9), await p.evaluate(`(()=>{const v=one.view,r=v.renderer,gl=r.getContext(),px=new Uint8Array(4),end=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px),mid=(t)=>t.sort((x,y)=>x-y)[t.length>>1],js=[],all=[],n0=r.info.render.frame;
      r.info.autoReset=false;let calls=0,tri=0;for(let i=0;i<40;i++){r.info.reset();end();const t=performance.now();one.game.tick(1/60);v.draw(one.game,1/60);js.push(performance.now()-t);end();all.push(performance.now()-t);calls+=r.info.render.calls/40;tri+=r.info.render.triangles/40}r.info.autoReset=true;
      return 'script '+mid(js).toFixed(2)+'  whole '+mid(all).toFixed(2)+' ms  calls '+Math.round(calls)+'  triangles '+(tri/1e6).toFixed(2)+'M  textures '+r.info.memory.textures+'  geometries '+r.info.memory.geometries})()`));
  }
  console.log('programs', await p.evaluate('one.view.renderer.info.programs.length'), 'heap', await p.evaluate('(performance.memory.usedJSHeapSize/1e6).toFixed(0)'), 'MB');
} else if (kind === 'hitch') {
  await open(a); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
  await p.evaluate(`window.t=[];let l=performance.now();const f=(n)=>{t.push([n-l,one.view.mode,one.game.world.time|0]);l=n;requestAnimationFrame(f)};requestAnimationFrame(f)`);
  for (const v of ['t1', 'field', 't2', 'runway', 'follow', 'tower', 'overhead', 'field']) { await p.evaluate(`one.game.select(one.game.world.planes.find(q=>q.phase!=='gate')?.id??null);one.view.setCamera('${v}',one.game.selected)`); await p.waitForTimeout(5000); }
  console.log(await p.evaluate(`(()=>{const d=t.slice(5).map(x=>x[0]),s=[...d].sort((x,y)=>x-y),q=(k)=>s[Math.floor(s.length*k)].toFixed(1);return 'frames '+d.length+' median '+q(.5)+' p95 '+q(.95)+' p99 '+q(.99)+' worst '+t.slice(5).sort((x,y)=>y[0]-x[0]).slice(0,8).map(x=>x[0].toFixed(0)+'@'+x[1]).join(' ')+' over50ms '+d.filter(x=>x>50).length})()`));
} else {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.argv[3] ?? 4) }); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
  await p.addInitScript(() => { window.long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); });
  const t = Date.now(); await p.goto(url); await p.waitForSelector('.title', { timeout: 120000 }); console.log('title after', Date.now() - t, 'ms'); await p.waitForTimeout(2500);
  console.log('long tasks', JSON.stringify(await p.evaluate('window.long.filter(x=>x[1]>120)')), 'sum', await p.evaluate('window.long.reduce((n,x)=>n+x[1],0)'));
  const u = Date.now(); await p.locator('.shift', { hasText: /Golden Gate|Sweet Tea|First Light/ }).click(); await p.waitForFunction("!document.querySelector('.title')"); await p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'); console.log('shift opens in', Date.now() - u, 'ms');
}
await b.close();
