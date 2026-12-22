// Measures the wing of every plane type and takes close pictures of a few with flaps and spoilers out. Usage: wings.mjs [types]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('console', (m) => { if (m.text().startsWith('no wing')) console.log(m.text()); }); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5199/?test&shift=bay-breeze'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.waitForTimeout(1500);
// every type in turn takes the place of a landing plane
const types = await p.evaluate(`(async () => { const { TYPES } = await import('/src/sim/aircraft.ts'); const { measure } = await import('/src/render/wings.ts'); const f = one.view.fleet; const out = {};
  for (const t of Object.values(TYPES)) { let m; try { m = await f.model(t.id); } catch { out[t.id] = 'no model'; continue; } const w = measure(m.low.values().next().value, t.span); out[t.id] = w ? w.cuts.map((c) => c.back.toFixed(1) + '/' + c.y.toFixed(1)).join(' ') : null; } return out; })()`);
console.log(types);
const want = process.argv.slice(2); let n = 0;
for (const type of want.length ? want : ['b738', 'a359', 'e75l', 'c68a']) {
  await p.evaluate(`(async () => { const { TYPES } = await import('/src/sim/aircraft.ts'); window.swap = TYPES['${type}']; })()`);
  for (let i = 0; i < 1500 && !(await p.evaluate("one.game.world.planes.some((q) => q.phase === 'rollout' && q.v > 40)")); i++) await p.evaluate('one.skip(.5)');
  await p.evaluate(`(() => { const q = one.game.world.planes.find((k) => k.phase === 'rollout' && k.v > 40); q.type = swap; q.alt = 0; one.game.select(q.id); one.view.setCamera('follow', q.id); Object.assign(one.view.cameras.chase, { yaw: 0.6, tilt: 0.42, far: swap.span * 1.35 }); one.game.world.step = () => {}; document.getElementById('hud').style.display = 'none'; document.getElementById('labels').style.display = 'none'; })()`);
  await p.waitForTimeout(3500); await p.screenshot({ path: `shots/wing${n++}.png` });
  await p.goto('http://localhost:5199/?test&shift=bay-breeze'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 });
}
await b.close();
