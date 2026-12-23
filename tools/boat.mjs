// Close pictures of the boats under way. node tools/boat.mjs <out.jpg> [shift]
import { chromium } from 'playwright'; import { execFileSync } from 'node:child_process';
const [out = 'shots/boats.jpg', shift = 'bay-breeze'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 600 } });
p.on('pageerror', (e) => console.log('pageerror', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.goto(`http://localhost:5199/?shift=${shift}&test`); await p.waitForFunction('window.one&&one.game&&!document.querySelector(".loading")', null, { timeout: 60000 }); await p.addStyleTag({ content: '#hud,#labels{display:none}' });
for (const [i, [n, far, tilt]] of [[0, 45, 0.15], [8, 60, 0.2], [12, 100, 0.2], [13, 330, 0.15]].entries()) { await p.evaluate(`(()=>{const k=one.view.sailing.boats[${n}],q=k.course.getPointAt(k.s/k.length);one.view.cameras.recall({x:q.x,y:2,z:q.z,far:${far},yaw:${2 + i * 0.4},tilt:${tilt},fov:45})})()`); await p.waitForTimeout(1500); await p.screenshot({ path: `shots/b${i}.png` }); }
await b.close(); execFileSync('/private/tmp/claude-503/s/785177185377/scratchpad/py/bin/python', ['tools/sheet.py', out, '2', ...[0, 1, 2, 3].map((i) => `shots/b${i}.png`)]);
