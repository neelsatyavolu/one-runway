// The slowest places to look from: a fixed handful of random views, each timed on the graphics card. AIRPORT=ksfo node tools/worst.mjs [views] [quality]
import { chromium } from 'playwright';
const sfo = process.env.AIRPORT === 'ksfo', [views = '60', quality = 'high'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto(`http://localhost:5199/?airport=${sfo ? 'sfo' : 'san'}&test&shift=${sfo ? 'sfo-rush' : 'bay-breeze'}&quality=${quality}`); await p.waitForFunction('window.one?.game&&!one.game.demo&&one.view.scene', null, { timeout: 60000 }); await p.evaluate('one.skip(300);one.game.paused=true');
let seed = 7; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), out = [];
for (let i = 0; i < +views; i++) {
  const at = { x: sfo ? 300 + next() * 2600 : 100 + next() * 2600, y: 0, z: sfo ? 100 + next() * 1500 : -500 + next() * 900, far: 60 * 25 ** next(), yaw: next() * 6.28, tilt: 0.12 + next() * 0.7, fov: 45 };
  await p.evaluate(`one.view.recall(${JSON.stringify(at)})`); await p.waitForTimeout(700);
  out.push([await p.evaluate(`(()=>{const v=one.view,r=v.renderer,gl=r.getContext(),px=new Uint8Array(4),go=(n)=>{const t=performance.now();for(let i=0;i<n;i++){r.shadowMap.needsUpdate=true;r.render(v.scene,v.camera);}gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return(performance.now()-t)/n;};go(4);const ms=[go(10),go(10),go(10)].sort((a,b)=>a-b)[1];r.info.autoReset=false;r.info.reset();r.shadowMap.needsUpdate=true;r.render(v.scene,v.camera);const c=r.info.render.calls,t=r.info.render.triangles;r.info.autoReset=true;return [+ms.toFixed(2),c,Math.round(t/1e3)]})()`), at]);
}
const ms = out.map((o) => o[0][0]).sort((a, c) => a - c); console.log(`${sfo ? 'SFO' : 'SAN'} ${quality}: middle ${ms[ms.length >> 1]} ms, slowest tenth from ${ms[Math.floor(ms.length * 0.9)]}, worst ${ms.at(-1)}`);
for (const [[t, c, n], a] of out.sort((a, c) => c[0][0] - a[0][0]).slice(0, 8)) console.log(`${t} ms ${c} calls ${n}k  x ${Math.round(a.x)} z ${Math.round(a.z)} far ${Math.round(a.far)} yaw ${a.yaw.toFixed(2)} tilt ${a.tilt.toFixed(2)}`);
await b.close();
