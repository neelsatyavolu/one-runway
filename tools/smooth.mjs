// How steady things look, frame by frame: a followed plane against the camera, a pushback, and the flight to a clicked plane.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?shift=bay-breeze&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 }); await p.waitForTimeout(1500);
/** Draws n frames of 1/60 s by hand and returns the worst frame-to-frame change of speed (pixels) of the plane and its card, and the eye's (metres). */
const run = (n) => p.evaluate(`((n)=>{const g=one.game,v=one.view,id=g.selected,out=[];for(let i=0;i<n;i++){g.tick(1/60);v.draw(g,1/60);const s=v.spot(id),f=v.fleet.crafts.get(id)?.group,e=v.camera.position,k=v.cameras.kept;if(!s||!f)break;
  const q=f.position.clone().project(v.camera);out.push([(q.x*.5+.5)*innerWidth,(.5-q.y*.5)*innerHeight,s.x,s.y,e.x,e.y,e.z,f.rotation.y])}
  const kick=(a,b)=>{let m=0,sum=0;for(let i=2;i<out.length;i++){const d=Math.hypot(...a.map(j=>out[i][j]-2*out[i-1][j]+out[i-2][j]));m=Math.max(m,d);sum+=d}return[+m.toFixed(2),+(sum/(out.length-2)).toFixed(3)]};
  return {frames:out.length,plane:kick([0,1]),tag:kick([2,3]),eye:kick([4,5,6]),turn:kick([7])}})(${n})`);
await p.evaluate('window.one.game.paused=false; const r=requestAnimationFrame; window.requestAnimationFrame=()=>0;'); await p.waitForTimeout(100);
const pick = (test) => p.evaluate(`(()=>{const q=one.game.world.planes.find(p=>${test});if(!q)return null;one.game.select(q.id);return q.id+' '+q.phase})()`);
const until = async (test, max = 600) => { for (let i = 0; i < max; i += 3) { const q = await pick(test); if (q) return q; await p.evaluate('one.skip(3)'); } return null; };
for (const [name, test] of [['final', "p.phase==='final'"], ['turning onto final', "p.phase==='pattern'&&Math.abs(p.roll)>.2"], ['taxiing', "p.phase==='taxiIn'&&p.v>6"], ['pushback', "p.phase==='push'&&p.v>1"], ['takeoff', "p.phase==='roll'&&p.v>30"]]) {
  const who = await until(test); if (!who) { console.log(name, 'none'); continue; }
  await p.evaluate("one.view.setCamera('tower')"); await run(150);
  await p.evaluate(`one.view.setCamera('follow', one.game.selected)`); const fly = await run(170), on = await run(120);
  console.log(name.padEnd(19), who.padEnd(17), 'flight', JSON.stringify(fly), '\n'.padEnd(38), 'following', JSON.stringify(on));
}
await b.close();
