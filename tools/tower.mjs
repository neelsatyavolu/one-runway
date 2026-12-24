// The tower view stays in the tower: node tools/tower.mjs <folder for pictures>; AIRPORT=ksfo. Drags, turns, zooms and shows a plane, and measures where the eye is.
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.', sfo = /sfo/.test(process.env.AIRPORT ?? ''), port = process.env.PORT ?? 5199; let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', t); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([[1440, 900], [390, 844]].map(async ([width, height]) => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage(), n = `${sfo ? 'sfo' : 'san'} ${width}`; p.on('pageerror', (e) => say(false, `${n} ${e.message}`));
  await p.goto(`http://localhost:${port}/?airport=${sfo ? 'sfo' : 'san'}&shift=${sfo ? 'sfo-golden-hour' : 'bay-breeze'}&test`); await p.waitForFunction('window.one?.view?.renderer && !one.game.demo', null, { timeout: 60000 }); await p.evaluate('one.skip(300)');
  await p.evaluate(`one.view.setCamera('t1')`); await p.waitForTimeout(2800); await p.evaluate(`one.view.setCamera('tower')`); await p.waitForTimeout(3500);
  const see = () => p.evaluate(`(()=>{const c=one.view.camera,k=one.view.cameras;return{x:c.position.x,y:c.position.y,z:c.position.z,yaw:k.now.yaw,tilt:k.now.tilt,fov:c.fov,mode:k.mode}})()`), a = await see(), mid = [width * 0.62, height * 0.5];
  const still = async (what, test) => { await p.waitForTimeout(900); const s = await see(), off = Math.hypot(s.x - a.x, s.y - a.y, s.z - a.z); say(off < 0.05 && s.mode === 'tower' && test(s), `${n} ${what}: eye moved ${off.toFixed(3)} m, yaw ${s.yaw.toFixed(2)}, tilt ${s.tilt.toFixed(2)}, lens ${s.fov.toFixed(0)}`); await p.screenshot({ path: `${out}/tw-${sfo ? 'sfo' : 'san'}-${width}-${what.replace(/ /g, '-')}.png` }); return s; };
  await still('at first', () => true);
  // what was under the pointer is still under it after a drag
  const world = await p.evaluate(`(()=>{const c=one.view.camera,v=c.position.clone().set(${(mid[0] / width) * 2 - 1},${1 - (mid[1] / height) * 2},.5).unproject(c).sub(c.position).normalize();return[v.x,v.y,v.z]})()`), dx = width * 0.2;
  await p.mouse.move(...mid); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(mid[0] - (dx * i) / 10, mid[1] + 4 * i); await p.mouse.up(); let was = await still('drag left', (s) => s.yaw > a.yaw);
  const now = await p.evaluate(`(()=>{const c=one.view.camera,v=c.position.clone().add({x:${world[0]}*500,y:${world[1]}*500,z:${world[2]}*500}).project(c);return[(v.x+1)/2*${width},(1-v.y)/2*${height}]})()`); say(Math.hypot(now[0] - mid[0] + dx, now[1] - mid[1] - 40) < width * 0.03, `${n} the picture stays under the pointer: ${(now[0] - mid[0] + dx).toFixed(0)}, ${(now[1] - mid[1] - 40).toFixed(0)} px off`);
  await p.mouse.move(...mid); for (let i = 0; i < 5; i++) await p.mouse.wheel(0, -120); was = await still('zoom in', (s) => s.fov < a.fov * 0.6); for (let i = 0; i < 9; i++) await p.mouse.wheel(0, 120); await still('zoom out', (s) => s.fov > was.fov);
  await p.keyboard.down('KeyA'); await p.waitForTimeout(1200); await p.keyboard.up('KeyA'); await still('turn by key', () => true);
  await p.evaluate(`one.view.look(${sfo ? '2400, 300' : '300, 0'})`); await p.waitForTimeout(1800); await still('look at a place', () => true);
  await p.evaluate(`one.view.cameras.look(0, 5000)`); await still('look up', (s) => s.tilt < 0);
})); await b.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
