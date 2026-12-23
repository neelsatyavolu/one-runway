// What drawing costs the graphics card at each sharpness, and each part of the scene hidden in turn. node tools/costs.mjs [view]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:5199/?test&shift=bay-breeze&quality=high'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.evaluate('one.skip(200)'); await p.evaluate(`one.view.setCamera('${process.argv[2] ?? 'field'}')`); await p.waitForTimeout(3000);
console.log(await p.evaluate(`(()=>{const v=one.view,r=v.renderer,gl=r.getContext(),px=new Uint8Array(4),S=v.scene,C=v.camera;v.draw=()=>{};
  const time=()=>{const t=[];for(let i=0;i<24;i++){const a=performance.now();for(let k=0;k<4;k++)r.render(S,C);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push((performance.now()-a)/4)}return t.sort((a,b)=>a-b)[8]};time();const out=[];
  for(const k of [2,1.5,1,.5]){r.setPixelRatio(k);time();out.push('ratio '+k+': '+time().toFixed(2))}r.setPixelRatio(2);time();const all=time(),cost=[];
  for(const o of S.children){if(!o.visible||o.isLight)continue;o.visible=false;cost.push([all-time(),(o.children.length?o.children.map(c=>c.material?.customProgramCacheKey?.()).slice(0,3)+' ('+o.children.length+')':o.material?.customProgramCacheKey?.().slice(0,24)||o.type)]);o.visible=true}
  return out.join('  ')+'\\nall '+all.toFixed(2)+'\\n'+cost.sort((a,b)=>b[0]-a[0]).slice(0,12).map(x=>x[0].toFixed(2)+' '+x[1]).join('\\n')})()`)); await b.close();
