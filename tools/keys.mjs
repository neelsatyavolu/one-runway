// Plays a shift with the keyboard alone: Q to the next waiting plane, then the first command that is offered.
// Checks that a person can finish a shift without a mouse, then watches a replay. Time is moved on between keys.
import { chromium } from 'playwright';
const id = process.argv[2] ?? 'first-light', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('error', m.text().slice(0, 200)); } });
await p.goto(`http://localhost:5199/?shift=${id}&test&quality=low`); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.waitForTimeout(800);
const used = {};
for (let i = 0; i < 600 && !(await p.evaluate('!!one.game.world.over')); i++) {
  if (await p.evaluate('!!one.game.menu')) await p.keyboard.press('Escape'); await p.keyboard.press('n');
  const c = await p.evaluate(`(() => { const g = one.game, w = g.world, q = g.plane; if (!q) return null; const list = g.commands(); const ok = (k) => list.find((c) => c.id === k);
    if (q.phase === 'holding' || q.phase === 'lined') { const f = one.fit(q.id); if (f.ok) return ok('takeoff') ?? null; const close = w.planes.some((o) => o.arrival && o.air && o.phase === 'final' && o.air.threshold - o.air.s < 6000); return /^Line up now/.test(f.reason) && !close ? ok('lineup') ?? null : null; }
    return ok('land') ?? ok('taxi') ?? list.find((c) => c.main) ?? null; })()`);
  if (c) { used[c.id] = (used[c.id] ?? 0) + 1; await p.keyboard.press(c.key); if (c.opens) await p.keyboard.press('Enter'); }
  await p.evaluate('one.skip(3, false)');
}
await p.waitForTimeout(500);
console.log(id, JSON.stringify(await p.evaluate('({ over: one.game.world.over, score: one.game.world.score, ...one.game.world.stats })')), JSON.stringify(used));
console.log('end', await p.evaluate('JSON.stringify([one.game.world.crash, one.game.world.time|0, one.game.world.events.slice(-6).map((e) => [e.at|0, e.text]), one.game.world.radio.slice(-10).map((r) => r.text ?? r)])'));
await p.screenshot({ path: `shots/keys-${id}.png` });
const strip = p.locator('.long canvas'); await strip.click({ position: { x: 300, y: 40 } }); await p.waitForTimeout(1500); console.log('replay', await p.locator('.replay .clock').textContent()); await p.screenshot({ path: `shots/replay-${id}.png` });
await p.getByRole('button', { name: 'Back to results' }).click(); console.log('back', await p.locator('.results').count(), 'errors', bad);
await b.close();
