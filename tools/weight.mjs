// What the picture costs, for computers slower than this one: node tools/weight.mjs [quality] [views,comma]; AIRPORT=ksfo
// Pixels: milliseconds for a million of them, by part, from a picture so large that nothing else counts (a fast card hides the difference at the usual size). Corners: triangles and calls, as drawn.
import { chromium } from 'playwright';
const [q = 'low', views = 'field,t1,runway'] = process.argv.slice(2), sfo = /sfo/.test(process.env.AIRPORT ?? ''), port = process.env.PORT ?? 5199;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.addInitScript(() => { const was = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => was((t) => { if (!window.stopped) f(t); }); });
await p.goto(`http://localhost:${port}/${sfo ? '?airport=sfo&shift=sfo-golden-hour' : '?shift=bay-breeze'}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && one.game && !one.game.demo', null, { timeout: 60000 }); await p.evaluate('one.skip(300)'); await p.waitForTimeout(6000); await p.evaluate('window.stopped = true'); await p.waitForTimeout(200);
for (const v of views.split(',')) {
  console.log(`== ${sfo ? 'ksfo' : 'ksan'} ${q} ${v}`, await p.evaluate(`(()=>{const v=one.view,R=v.renderer,gl=R.getContext(),px=new Uint8Array(4),end=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    v.setCamera('${v}');for(let i=0;i<240;i++){one.game.tick(1/60);v.cameras.update(one.game.seen,1/60,v.height)}
    let n=0,tri=0,shade=0;R.info.autoReset=false;for(let i=0;i<8;i++){R.info.reset();one.game.tick(1/60);v.draw(one.game,1/60);n+=R.info.render.calls/8;tri+=R.info.render.triangles/8}
    const seen=R.getPixelRatio(),mp=innerWidth*innerHeight*9/1e6,go=()=>{v.finish?.begin(R);R.render(v.scene,v.camera);v.finish?.end(R,v.camera,{corner:v.rung>1?0:1,...v.weather.finish})};
    R.shadowMap.needsUpdate=false;R.setPixelRatio(3);
    const cost=(f,k=6)=>{const a=[];for(let j=0;j<4;j++){end();const t=performance.now();for(let i=0;i<k;i++)f();end();a.push((performance.now()-t)/k)}return Math.min(...a)};cost(go);
    const all=cost(go),bare=v.finish?cost(()=>R.render(v.scene,v.camera)):all,out=[],kids=v.scene.children.map((o,i)=>[i,o]).filter(([,o])=>o.visible&&!o.isLight),name=(o)=>{let m;o.traverse(x=>{m??=x.material});m=Array.isArray(m)?m[0]:m;return o.name||String(m?.customProgramCacheKey?.()??o.type).slice(0,24)};
    const tris=(f)=>{R.info.reset();f();return R.info.render.triangles},T=tris(go);
    for(const [i,o] of kids){if(name(o)==='plane')continue;o.visible=false;out.push([all-cost(go,4),T-tris(go),i,name(o)]);o.visible=true}
    v.resize();return Math.round(n)+' calls, '+(tri/1e6).toFixed(2)+'M triangles, drawn at '+seen+', '+(all/mp).toFixed(2)+' ms a megapixel ('+(bare/mp).toFixed(2)+' without the finish)\\n'+out.map(([c,n,i,s])=>[c/mp,n/1e3,i,s]).filter(x=>x[0]>all/mp*.03||x[1]>25).sort((x,y)=>y[0]-x[0]).map(x=>'  '+x[0].toFixed(2)+'  '+x[1].toFixed(0).padStart(5)+'k  #'+x[2]+' '+x[3]).join('\\n')})()`));
}
await b.close();
