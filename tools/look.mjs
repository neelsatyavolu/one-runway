// Free viewpoints for a close look; 'taxiOut,far,yaw,tilt' looks at the first plane in that phase, yaw counted from its nose. node tools/look.mjs <out.jpg> <shift> <at seconds> 'x,y,z,far,yaw,tilt[,fov]' ...
import { chromium } from 'playwright'; import { execFileSync } from 'node:child_process'; import { mkdirSync } from 'node:fs';
const [, , out, shift, at, ...views] = process.argv; mkdirSync('shots/look', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 750 } });
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('error', m.text().slice(0, 900)); });
await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=high`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 });
await p.evaluate(`one.skip(${at})`); await p.addStyleTag({ content: '#hud,#labels{display:none}' }); await p.waitForTimeout(2500); const files = [];
for (const [i, v] of views.entries()) { const w = v.split(','), pl = isNaN(+w[0]) ? await p.evaluate(`(()=>{for(let i=0;i<400;i++){const q=one.game.world.planes.find(p=>p.phase==='${w[0]}'&&(p.v>2||p.phase==='lined'));if(q)return [q.x,3,q.z,q.h];one.skip(1)}return [0,0,0,0]})()`) : null;
  const [x, y, z, far, yaw, tilt, fov = 45] = pl ? [pl[0], 3, pl[2], +w[1], pl[3] + +w[2], +w[3]] : w.map(Number); await p.evaluate(`one.view.cameras.recall(${JSON.stringify({ x, y, z, far, yaw, tilt, fov })})`); await p.waitForTimeout(1700); const f = `shots/look/${i}.png`; await p.screenshot({ path: f }); files.push(f); }
console.log(await p.evaluate('JSON.stringify({ calls: one.view.renderer.info.render.calls, tri: one.view.renderer.info.render.triangles })')); await b.close();
execFileSync('/private/tmp/claude-503/s/785177185377/scratchpad/py/bin/python', ['tools/sheet.py', out, '2', ...files]);
