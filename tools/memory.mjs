// What the page holds in memory: the browser's own count after a clean-up, and the mesh arrays still kept beside their copies on the card. AIRPORT=ksfo node tools/memory.mjs [quality]
import { chromium } from 'playwright';
const sfo = process.env.AIRPORT === 'ksfo', q = process.argv[2] ?? 'high';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), cdp = await p.context().newCDPSession(p);
p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${sfo ? 'sfo' : 'san'}&test&shift=${sfo ? 'sfo-rush' : 'bay-breeze'}&quality=${q}`); await p.waitForFunction('window.one?.game&&!one.game.demo&&one.view.scene', null, { timeout: 60000 }); await p.evaluate('one.skip(400)');
for (const v of ['field', 't1', 'overhead']) { await p.evaluate(`one.view.setCamera('${v}')`); await p.waitForTimeout(3500); }
await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(500); await cdp.send('HeapProfiler.collectGarbage');
const u = await cdp.send('Runtime.getHeapUsage'), mb = (n) => (n / 1e6).toFixed(0).padStart(5) + ' MB ';
console.log(`${sfo ? 'SFO' : 'SAN'} ${q}: script objects${mb(u.usedSize)} arrays${mb(u.backingStorageSize ?? 0)} embedder${mb(u.embedderHeapUsedSize ?? 0)}`);
console.log((await p.evaluate(`(()=>{const seen=new Map(),add=(a,n)=>{const b=a?.array?.buffer;if(b&&!seen.has(b))seen.set(b,[b.byteLength,n]);};
  one.view.scene.traverse(o=>{const g=o.geometry;let top=o;while(top.parent&&top.parent!==one.view.scene)top=top.parent;const n=(top.name||[].concat(o.material??[])[0]?.customProgramCacheKey?.()?.slice(0,24)||top.type)+' '+(o.name||'');if(g){for(const k in g.attributes)add(g.attributes[k].isInterleavedBufferAttribute?g.attributes[k].data:g.attributes[k],n);add(g.index,n);}add(o.instanceMatrix,n+' instances');add(o.instanceColor,n+' instances');});
  const by={};for(const [s,n] of seen.values())by[n]=(by[n]??0)+s;const t=Object.values(by).reduce((a,b)=>a+b,0);return ['mesh arrays in all '+(t/1e6).toFixed(0)+' MB',...Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,22).map(([n,s])=>(s/1e6).toFixed(1).padStart(7)+' '+n)];})()`)).join('\n'));
await b.close();
