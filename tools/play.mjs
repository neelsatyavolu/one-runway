// The game as a player sees it, full interface. node tools/play.mjs <out.png> [shift] [skip s] [view, or follow:<phase>[:seconds]] [w] [h]
import { chromium } from 'playwright';
const [out, shift = 'bay-breeze', skip = '260', view = 'tower', w = '1440', h = '900'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:5199/?${/^(sfo|atl)/.test(shift) ? `airport=${shift.slice(0, 3)}&` : ''}shift=${shift}&test`); await p.waitForFunction('window.one?.game && window.one.view', null, { timeout: 40000 });
await p.evaluate(`one.skip(${skip}); `); const [kind, phase, wait = 0] = view.split(':');
if (phase) await p.evaluate(`(() => { for (let i = 0; i < 900; i++) { const q = one.game.world.planes.find((p) => p.phase === '${phase}' && one.game.world.time - p.since > ${wait}); if (q) { one.game.select(q.id); one.view.setCamera('${kind}', q.id); return; } one.skip(1); } })()`); else await p.evaluate(`one.view.setCamera('${view}')`);
 await p.waitForTimeout(2200); await p.screenshot({ path: out }); await b.close();
