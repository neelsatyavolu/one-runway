// What is drawn, part by part: calls, triangles and objects looked at; node tools/calls.mjs [quality] [view]; AIRPORT=ksfo
import { chromium } from 'playwright';
const [q = 'low', view = 'field'] = process.argv.slice(2), sfo = /sfo/.test(process.env.AIRPORT ?? ''), port = process.env.PORT ?? 5199;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${port}/${sfo ? '?airport=sfo&shift=sfo-golden-hour' : '?shift=bay-breeze'}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && one.game && !one.game.demo', null, { timeout: 60000 });
await p.evaluate(`(one.skip(120), one.view.setCamera('${view}'))`); await p.waitForTimeout(6000);
console.log(`== ${sfo ? 'ksfo' : 'ksan'} ${q} ${view}`); console.log(await p.evaluate(`(()=>{const v=one.view,R=v.renderer;R.info.autoReset=false;const run=()=>{R.info.reset();R.shadowMap.needsUpdate=false;R.render(v.scene,v.camera);return[R.info.render.calls,R.info.render.triangles]},all=run(),out=[];let objects=0;v.scene.traverse(()=>objects++);
  const heap=performance.memory?Math.round(performance.memory.usedJSHeapSize/1e6):0,groups={};
  v.scene.children.forEach((o,i)=>{if(!o.visible||o.isLight)return;o.visible=false;const n=run();o.visible=true;let k=0,m;o.traverse((x)=>{k++;m??=x.material});m=Array.isArray(m)?m[0]:m;const name=o.name||(o.userData.what)||(m?.customProgramCacheKey?String(m.customProgramCacheKey()).slice(0,22):o.type),g=groups[name]??=[0,0,0];g[0]+=all[0]-n[0];g[1]+=(all[1]-n[1])/1e3;g[2]+=k});
  return all[0]+' calls, '+Math.round(all[1]/1e3)+'k triangles, '+objects+' objects, heap '+heap+' MB\\n'+Object.entries(groups).sort((a,b)=>b[1][0]-a[1][0]).slice(0,24).map(([k,g])=>String(g[0]).padStart(4)+' calls '+String(Math.round(g[1])).padStart(5)+'k '+String(g[2]).padStart(5)+' objects  '+k).join('\\n')})()`));
await b.close();
