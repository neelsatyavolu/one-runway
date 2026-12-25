// Frames that take too long while somebody plays: views changed, planes clicked and followed, orders given. node tools/hitch.mjs [airport] [shift] [quality] [slowdown]
import { chromium } from 'playwright';
const [a = 'san', id = 'bay-breeze', q = 'high', slow = '1'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), c = await p.context().newCDPSession(p);
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${id}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.waitForTimeout(3000);
await p.evaluate('one.skip(300); one.game.paused = false'); await p.waitForTimeout(1500); if (+slow > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: +slow });
await p.evaluate(`(() => { window.hitches = []; let last = performance.now(); window.doing = 'start'; const f = (t) => { const now = performance.now(), d = now - last; last = now; if (d > 34) hitches.push([doing, Math.round(d)]); requestAnimationFrame(f); }; requestAnimationFrame(f);
  window.tasks = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) tasks.push([doing, Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); })()`);
const act = async (name, code, wait) => { await p.evaluate(`doing = ${JSON.stringify(name)}; ${code}`); await p.waitForTimeout(wait); };
await act('sitting', '', 2500);
for (const v of ['tower', 't1', 't2', 'overhead', 'runway', 'field']) await act(`view ${v}`, `one.view.setCamera('${v}')`, 1900);
for (const [n, t] of [['taxiing', "/taxi/.test(p.phase)"], ['at a gate', "p.phase==='gate'"], ['inbound', "p.phase==='pattern'||p.phase==='final'"], ['pushed', "['push','ready','holding'].includes(p.phase)"]]) await act(`follow ${n}`, `(() => { const p = one.game.world.planes.find((p) => ${t}); if (p) { one.game.select(p.id); one.view.setCamera('follow', p.id); } })()`, 2600);
await act('let go', "one.game.select(null); one.view.setCamera('field')", 2000);
const [h, t] = await p.evaluate('[hitches, tasks]'), sum = (l) => { const m = {}; for (const [k, d] of l) (m[k] ??= []).push(d); return Object.entries(m).map(([k, d]) => `${k}: ${d.sort((x, y) => y - x).slice(0, 4).join(' ')}${d.length > 4 ? ` (${d.length})` : ''}`).join(', ') || 'none'; };
console.log(`${a} ${q} x${slow}\n  frames over 34 ms: ${sum(h)}\n  tasks over 50 ms: ${sum(t)}`); await b.close();
