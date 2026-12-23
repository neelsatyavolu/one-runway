// The game as a player sees it, full interface. node tools/play.mjs <out.png> [shift] [skip s] [view] [w] [h]
import { chromium } from 'playwright';
const [out, shift = 'bay-breeze', skip = '260', view = 'tower', w = '1440', h = '900'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:5199/?shift=${shift}&test`); await p.waitForFunction('window.one?.game && window.one.view', null, { timeout: 40000 });
await p.evaluate(`one.skip(${skip}); one.view.setCamera('${view}')`); await p.waitForTimeout(2200); await p.screenshot({ path: out }); await b.close();
