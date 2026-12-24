// What each part of the picture costs the graphics card: the frame with and without it by turns, so a warming machine spoils nothing.
// AIRPORT=ksfo node tools/costs.mjs [view] [quality]
import { chromium } from 'playwright';
const sfo = process.env.AIRPORT === 'ksfo', [view = 'field', quality = 'high'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto(`http://localhost:5199/?airport=${sfo ? 'sfo' : 'san'}&test&shift=${sfo ? 'sfo-rush' : 'bay-breeze'}&quality=${quality}`); await p.waitForFunction('window.one?.game&&!one.game.demo&&one.view.scene', null, { timeout: 60000 }); await p.evaluate('one.skip(300)');
await p.evaluate(`one.game.paused=true;one.view.setCamera('${view}')`); await p.waitForTimeout(3000);
console.log(`== ${sfo ? 'SFO' : 'SAN'} ${view} ${quality}\n` + await p.evaluate(`(()=>{const v=one.view,r=v.renderer,gl=r.getContext(),px=new Uint8Array(4),S=v.scene,C=v.camera;v.draw=()=>{};
  const some=(n)=>{const t0=performance.now();for(let i=0;i<n;i++)r.render(S,C);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return (performance.now()-t0)/n;}; some(60);
  const mid=(l)=>l.sort((a,b)=>a-b)[l.length>>1], all=[], cost=(name,set)=>{const d=[];for(let i=0;i<9;i++){const a=some(6);set(true);some(1);const c=some(6);set(false);some(1);all.push(a);d.push(a-c);}return [name,mid(d)];};
  const hide=(list)=>{const l=list.filter(o=>o&&o.visible);return (on)=>l.forEach(o=>o.visible=!on);}, key=(k)=>S.children.filter(o=>{let hit=false;o.traverse?.(m=>{const f=m.material&&[].concat(m.material)[0];if(f?.customProgramCacheKey?.()===k||f?.userData?.key===k)hit=true;});return hit;});
  const sky=S.children.find(o=>o.renderOrder===-2.5), sun=S.children.find(o=>o.isDirectionalLight), planes=S.children.filter(o=>o.type==='Group'&&o.children.length===2);
  const out=[cost('shadow map drawn again',(on)=>{r.shadowMap.autoUpdate=!on;}),cost('sky',hide([sky])),cost('sky, if drawn last',(on)=>{sky.renderOrder=on?1.5:-2.5;}),
    ...['land','city','streets','car-parks','field-paint','trees','structures','vehicles','roads','homes'].map(k=>cost(k,hide(key(k)))),cost('planes and other pairs',hide(planes)),cost('receiving shadows at all',(on)=>{sun.castShadow=!on;})];
  return ['whole '+mid(all).toFixed(2),...out.sort((a,b)=>b[1]-a[1]).map(([n,t])=>t.toFixed(2).padStart(6)+' ms  '+n)].join('\\n');})()`));
await b.close();
