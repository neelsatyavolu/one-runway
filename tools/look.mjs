// Free viewpoints for a close look. node tools/look.mjs <out.jpg> <shift> <at seconds> 'x,y,z,far,yaw,tilt[,fov]' ...
import { chromium } from 'playwright'; import { execFileSync } from 'node:child_process'; import { mkdirSync } from 'node:fs';
const [, , out, shift, at, ...views] = process.argv; mkdirSync('shots/look', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 750 } });
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('error', m.text().slice(0, 900)); });
await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=high`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 });
await p.evaluate(`one.skip(${at})`); await p.addStyleTag({ content: '#hud,#labels{display:none}' }); await p.waitForTimeout(2500); const files = [];
for (const [i, v] of views.entries()) { const [x, y, z, far, yaw, tilt, fov = 45] = v.split(',').map(Number); await p.evaluate(`one.view.cameras.recall(${JSON.stringify({ x, y, z, far, yaw, tilt, fov })})`); await p.waitForTimeout(1700); const f = `shots/look/${i}.png`; await p.screenshot({ path: f }); files.push(f); }
console.log(await p.evaluate('JSON.stringify({ calls: one.view.renderer.info.render.calls, tri: one.view.renderer.info.render.triangles })')); await b.close();
execFileSync('/private/tmp/claude-503/s/785177185377/scratchpad/py/bin/python', ['tools/sheet.py', out, '2', ...files]);
