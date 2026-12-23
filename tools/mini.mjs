// The two minimaps at each size: click a plane in the air, one on the ground, bare ground, and fold it.
import { chromium } from 'playwright';
const shots = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
for (const [shift, width, height] of [['bay-breeze', 1440, 900], ['turnaround', 1000, 760], ['first-light', 390, 844], ['first-light', 1440, 900]]) {
  const p = await b.newPage({ viewport: { width, height } }), n = `${shift} ${width}`; p.on('pageerror', (e) => check(`${n} no errors`, false, e.message));
  await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.waitForTimeout(2500);
  if (width < 561) { check(`${n} starts folded`, await p.evaluate("document.querySelector('.mini .pane').hidden")); if (shots) await p.screenshot({ path: `${shots}/mini-${n}-folded.png` }); await p.keyboard.press('b'); }
  await p.waitForTimeout(1500); if (shots) await p.screenshot({ path: `${shots}/mini-${n}.png` });
  // a plane alone on the map, found through the same sums the map uses
  const spot = (air) => p.evaluate(`(async()=>{const m=await import('/src/ui/minimap.ts'),el=document.querySelectorAll('.mini canvas')[${air?0:1}],r=el.getBoundingClientRect(),w=one.game.world,f=${air}?m.skyFrame(el.clientWidth,w.end):m.airportFrame(el.clientWidth),s=w.planes.filter(q=>(q.alt>1)===${air}).map(q=>[q,...m.toMap(f,q.x,q.z)]);for(const [q,x,y] of s){if(q.phase==='gate'||q.phase==='parked')continue;if(x<4||y<4||x>f.w-4||y>f.h-4)continue;if(s.every(([o,a,b])=>o===q||Math.hypot(a-x,b-y)>16))return[r.x+x,r.y+y,q.id]}return null})()`);
  const clear = async () => { await p.evaluate("one.game.select(null);one.view.setCamera('tower')"); await p.waitForTimeout(1300); };
  await clear(); let s = await spot(true); if (s) { await p.mouse.click(s[0], s[1]); await p.waitForTimeout(1500); check(`${n} air plane`, await p.evaluate(`one.game.selected==='${s[2]}'&&one.view.mode==='follow'`)); if (shots) await p.screenshot({ path: `${shots}/mini-${n}-air.png` }); }
  await clear(); s = await spot(false); if (s) { await p.mouse.click(s[0], s[1]); await p.waitForTimeout(400); check(`${n} ground plane`, await p.evaluate(`one.game.selected==='${s[2]}'`)); }
  await clear(); const g = await p.evaluate(`(async()=>{const m=await import('/src/ui/minimap.ts'),el=document.querySelectorAll('.mini canvas')[1],r=el.getBoundingClientRect(),f=m.airportFrame(el.clientWidth),[x,y]=m.toMap(f,500,-450);return [r.x+x,r.y+y]})()`);
  await p.mouse.click(...g); await p.waitForTimeout(1500); const k = await p.evaluate('one.view.kept'); check(`${n} bare ground`, Math.hypot(k.x - 500, k.z + 450) < 30, `${k.x.toFixed(0)}, ${k.z.toFixed(0)}`);
  await p.click('.mini .fold'); check(`${n} folds`, await p.evaluate("document.querySelector('.mini .pane').hidden")); await p.close();
}
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
