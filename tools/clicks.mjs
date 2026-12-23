// Plays a shift with the mouse alone: clicks the plane itself when it can be seen, else its pointer or its line in the list,
// then the button the card offers. Looks for tags that overlap or hide on the way. node tools/clicks.mjs [shift] [width]
import { chromium } from 'playwright';
const id = process.argv[2] ?? 'bay-breeze', w = Number(process.argv[3] ?? 1440), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 } });
let bad = 0; const n = { plane: 0, pointer: 0, strip: 0, missed: 0, overlaps: 0, hidden: 0, checks: 0 }; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?shift=${id}&test&quality=low`); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.waitForTimeout(800);
const views = ['tower', 't1', 't2', 'overhead', 'runway']; let k = 0; const began = Date.now();
while (!(await p.evaluate('!!one.game.world.over')) && Date.now() - began < 62000) {
  if (k++ % 9 === 0) { await p.evaluate(`one.view.setCamera('${views[(k / 9 | 0) % 5]}')`); await p.waitForTimeout(950); }
  const plan = await p.evaluate(`(() => { const g = one.game, w = g.world; for (const q of w.planes) { const was = g.selected; g.selected = q.id; const list = g.commands(); g.selected = was; const ok = (k) => list.find((c) => c.id === k);
    let c = null; if (q.phase === 'holding' || q.phase === 'lined') { const f = one.fit(q.id); if (f?.ok) c = ok('takeoff'); } else c = ok('land') ?? (q.routed ? null : ok('taxi')) ?? ok('cross') ?? ok('continue'); if (q.phase === 'pattern' && c?.id !== 'land') c = null; if (q.phase === 'final' && c?.id === 'taxi') c = null;
    if (c) { const s = one.view.spot(q.id); return { id: q.id, cmd: c.id, opens: !!c.opens, x: s?.x, y: s?.y, on: !!s?.on }; } } return null; })()`);
  if (plan) {
    await p.mouse.move(5, 5); await p.waitForTimeout(120); let how = null; // the list redraws a few times a second
    const top = plan.on ? await p.evaluate(`document.elementFromPoint(${plan.x},${plan.y})?.tagName`) : '';
    if (top === 'CANVAS') { await p.mouse.click(plan.x, plan.y); how = 'plane'; }
    if (!how || (await p.evaluate('one.game.selected')) !== plan.id) { const q = p.locator(`.pointer[data-plane="${plan.id}"]`); if (await q.isVisible().catch(() => false)) { await q.click({ timeout: 1500 }).catch(() => {}); how = 'pointer'; } }
    if ((await p.evaluate('one.game.selected')) !== plan.id) { const q = p.locator(`.strip[data-plane="${plan.id}"]`); if (!(await q.count()) || !(await q.isVisible())) await p.locator('.board .fold').click().catch(() => {}); await q.click({ timeout: 1500 }).catch(() => {}); how = 'strip'; }
    if ((await p.evaluate('one.game.selected')) === plan.id) { n[how]++; await p.locator(`.card .cmd[data-id=${plan.cmd}]`).click({ timeout: 1500 }).catch((e) => { n.missed++; console.log('missed', plan.id, plan.cmd, e.message.split('\n').slice(0, 9).join(' ').slice(-160)); }); if (plan.opens) await p.locator('.card .menu > button').first().click({ timeout: 1500 }).catch(() => n.missed++); }
    else { n.missed++; if (n.missed < 9) console.log('missed', plan.id, how, await p.evaluate(`(() => { const q = one.game.world.plane('${plan.id}'); return [q?.phase, one.game.selected, !!document.querySelector('.strip[data-plane="${plan.id}"]'), document.querySelector('.board')?.getBoundingClientRect().height, (() => { const r = document.querySelector('.strip[data-plane="${plan.id}"]')?.getBoundingClientRect(); return r ? Math.round(r.x + r.width / 2) + ',' + Math.round(r.y + r.height / 2) + ' under ' + document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.outerHTML.slice(0, 80) : ''; })()].join(' '); })()`)); }
  }
  const o = await p.evaluate(`(() => { const r = [...document.querySelectorAll('.tag:not([hidden]),.pointer:not([hidden]),.board .group:not([hidden]),.fold,.top,.ribbon,.card:not([hidden])')].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width); let n = 0; const seen = []; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const [e, a] = r[i], [f, b] = r[j]; if (!/tag|pointer/.test(e.className) && !/tag|pointer/.test(f.className)) continue; if (e.contains(f) || f.contains(e)) continue; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) { n++; seen.push(e.className + ':' + e.textContent.slice(0, 20) + ' / ' + f.className + ':' + f.textContent.slice(0, 20)); } } return [n, seen[0], one.game.world.planes.length]; })()`);
  n.checks++; if (o[0]) { n.overlaps += o[0]; if (n.overlaps < 6) console.log('overlap', o[1]); }
  await p.evaluate('one.skip(3, false)');
}
console.log(id, w, JSON.stringify(n), JSON.stringify(await p.evaluate('({ over: one.game.world.over, score: Math.round(one.game.world.score), target: one.game.world.scenario.target, landed: one.game.world.stats.landed, departed: one.game.world.stats.departed, conflicts: one.game.world.stats.conflicts })')), 'errors', bad, `${((Date.now() - began) / 1000).toFixed(0)}s`);
await p.screenshot({ path: `shots/clicks-${id}-${w}.png` }); await b.close();
