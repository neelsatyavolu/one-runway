// Triangles by thing, in the picture and in the shadow map. AIRPORT=ksfo node tools/triangles.mjs [quality] [view ...]
import { chromium } from 'playwright';
const sfo = process.env.AIRPORT === 'ksfo', [quality = 'high', ...views] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto(`http://localhost:5199/?airport=${sfo ? 'sfo' : 'san'}&test&shift=${sfo ? 'sfo-rush' : 'bay-breeze'}&quality=${quality}`); await p.waitForFunction('window.one?.game&&!one.game.demo&&one.view.scene', null, { timeout: 60000 }); await p.evaluate('one.skip(300);one.game.paused=true');
for (const v of views.length ? views : ['field', 't1']) {
  await p.evaluate(`one.view.setCamera('${v}',null)`); await p.waitForTimeout(2600);
  console.log(`== ${sfo ? 'SFO' : 'SAN'} ${v} ${quality}\n` + await p.evaluate(`(()=>{const v=one.view,r=v.renderer,S=v.scene,C=v.camera,keep=v.draw;v.draw=()=>{};r.info.autoReset=false;const sun=S.children.find(o=>o.isDirectionalLight);
    const count=()=>{r.info.reset();r.shadowMap.needsUpdate=true;r.render(S,C);const all=r.info.render.triangles,c=r.info.render.calls;const s=sun.castShadow;sun.castShadow=false;r.info.reset();r.shadowMap.needsUpdate=true;r.render(S,C);const n=r.info.render.triangles,d=r.info.render.calls;sun.castShadow=s;return [n,all-n,d,c-d];};
    const name=(o)=>{let k='';o.traverse(m=>{if(k||!m.material)return;const f=[].concat(m.material)[0];k=f?.customProgramCacheKey?.()||f?.type||'';});return (o.name||k||o.type).slice(0,34).replace(/\\s+/g,' ');};
    const base=count(),sum={};for(const o of S.children){if(!o.visible||o.isLight)continue;o.visible=false;const c=count();o.visible=true;const k=name(o),t=sum[k]??=[0,0,0,0];base.forEach((x,i)=>t[i]+=x-c[i]);}
    r.info.autoReset=true;v.draw=keep;const row=(k,t)=>String(Math.round(t[0]/1e3)).padStart(6)+'k '+String(Math.round(t[1]/1e3)).padStart(6)+'k in shadow '+String(t[2]).padStart(5)+' calls '+String(t[3]).padStart(4)+'  '+k;
    return [row('all',base),...Object.entries(sum).sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]).slice(0,22).map(([k,t])=>row(k,t))].join('\\n');})()`));
}
await b.close();
