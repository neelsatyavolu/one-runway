// What a second of play costs this Mac: processor and graphics time of the browser's own processes, as the system counts them.
//   node tools/power.mjs [sfo,san,atl] [quality]     HZ=120 (the screen imitated), URL=http://localhost:5199/, SECS=6
import { execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { chromium } from 'playwright';
const airs = (process.argv[2] ?? 'san,sfo,atl').split(','), quality = process.argv[3] ?? 'high', hz = +(process.env.HZ ?? 120), secs = +(process.env.SECS ?? 6), url = process.env.URL ?? 'http://localhost:5199/';
const dir = mkdtempSync(join(tmpdir(), 'power-')), use = () => JSON.parse(execFileSync('python3', [new URL('power/use.py', import.meta.url).pathname, dir]));
const ctx = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
// a screen of another rate than headless Chrome's 60: frames are asked for by a clock in a worker
await ctx.addInitScript((hz) => {
  const w = new Worker(URL.createObjectURL(new Blob([`let n=0;const t0=performance.now();setInterval(()=>{const k=Math.floor((performance.now()-t0)/${1000 / hz});if(k>n){n=k;postMessage(0)}},1)`])));
  let all = new Map(), id = 0; window.__asked = 0; w.onmessage = () => { const now = all; all = new Map(); window.__asked++; const t = performance.now(); for (const f of now.values()) f(t); };
  window.requestAnimationFrame = (f) => { all.set(++id, f); return id; }; window.cancelAnimationFrame = (i) => { all.delete(i); };
}, hz);
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
const wait = (ms) => p.waitForTimeout(ms), r = (v) => (v * 100).toFixed(1).padStart(6);
async function measure(name) {
  const count = () => p.evaluate(`[one?.view?.frames ?? one?.view?.renderer?.info.render.frame ?? 0, document.querySelector('canvas')?.width ?? 0]`).catch(() => [0, 0]), f0 = await count(), a = use(); await wait(secs * 1000); const z = use(), f1 = await count(), s = z.t - a.t;
  console.log(`${name.padEnd(22)} graphics ${r((z.gpu - a.gpu) / s)} %   processor ${r((z.cpu - a.cpu) / s)} % of a core   passes/s ${((f1[0] - f0[0]) / s).toFixed(0).padStart(5)}   wide ${f1[1]}`);
}
for (const air of airs) {
  await p.goto(`${url}?airport=${air}&shift=open-shift&test&quality=${quality}`); await p.waitForFunction('window.one?.game&&!one.game.demo&&one.view.scene', null, { timeout: 60000 }); await p.evaluate('one.skip(600)'); await wait(5000);
  for (const v of ['field', 't1']) { await p.evaluate(`one.view.setCamera('${v}')`); await wait(3500); await measure(`${air} ${v} still`); }
  await p.evaluate(`(()=>{const c=one.view.cameras,k=(on)=>c.key('ArrowLeft',on,false);k(true);window.__stop=()=>k(false)})()`); await wait(300); await measure(`${air} t1 moving`); await p.evaluate('__stop()');
  await p.evaluate(`one.view.setCamera('field')`); await wait(2500); await p.keyboard.press('Space'); await wait(3000); await measure(`${air} paused`);
}
await ctx.close(); rmSync(dir, { recursive: true, force: true });
