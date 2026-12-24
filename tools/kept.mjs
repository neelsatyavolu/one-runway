// The light version draws what stands still once and keeps it (keptScene.ts): is that the same picture? node tools/kept.mjs <folder for pictures>; AIRPORT=ksfo
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.', sfo = /sfo/.test(process.env.AIRPORT ?? ''), port = process.env.PORT ?? 5199;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all((sfo ? ['sfo-golden-hour', 'sfo-red-eye'] : ['bay-breeze', 'last-call']).map(async (shift) => {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message)); p.on('console', (m) => { if (m.type() === 'error' || /GL|THREE/.test(m.text())) console.log(m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${port}/?airport=${sfo ? 'sfo' : 'san'}&shift=${shift}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && one.game && !one.game.demo', null, { timeout: 60000 }); await p.evaluate('one.skip(300)'); await p.waitForTimeout(5000);
  for (const v of ['field', 'tower', 't1', 't2', 'runway']) {
    await p.evaluate(`one.view.setCamera('${v}')`); await p.waitForTimeout(3500);
    // The same moment drawn both ways, and read back in the same breath. Patches of 4 by 4 pixels are compared, for single pixels on far
    // roofs are smoothed a little differently, which nobody sees; something missing or out of place still shows.
    const [n, worst, a, c] = await p.evaluate(`(()=>{const v=one.view,r=v.renderer,gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,k=v.picture,shot=()=>{const x=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,x);return x},url=()=>r.domElement.toDataURL('image/png');
      k.forget();v.draw(one.game,0);v.draw(one.game,0);const A=shot(),ua=url();v.camera.layers.set(0);v.camera.layers.enable(1);r.render(v.scene,v.camera);const B=shot(),ub=url();let n=0,all=0,worst=0;for(let y=0;y+4<=h;y+=4)for(let x=0;x+4<=w;x+=4){all++;let d=0;for(let c=0;c<3;c++){let t=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++){const k=((y+j)*w+x+i)*4+c;t+=A[k]-B[k]}d=Math.max(d,Math.abs(t/16))}if(d>20)n++;if(d>worst)worst=d}return[(n/all*100).toFixed(3),worst.toFixed(0),ua,ub]})()`);
    console.log(Number(n) < 0.25 ? 'ok  ' : 'FAIL', shift, v, `${n}% of the patches differ, at most ${worst}`);
    const { writeFileSync } = await import('node:fs'); for (const [x, u] of [['kept', a], ['whole', c]]) writeFileSync(`${out}/k-${shift}-${v}-${x}.png`, Buffer.from(u.split(',')[1], 'base64'));
  }
})); await b.close();
