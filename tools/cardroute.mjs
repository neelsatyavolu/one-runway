// Does the card ever hide the route of the plane it is about?  node tools/cardroute.mjs san|sfo [width] [height]   Needs the game running on PORT (5199).
import { chromium } from 'playwright';
const [ap = 'san', w = '1440', h = '900'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: +w, height: +h } })).newPage(); p.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${ap}&test&quality=low&shift=${ap === 'sfo' ? 'sfo-golden-hour' : 'bay-breeze'}`); await p.waitForFunction('window.one?.view?.renderer && !one.game.demo', null, { timeout: 60000 }); await p.evaluate('one.skip(500)');
const rows = await p.evaluate(async () => {
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }), g = one.game, v = one.view, out = [];
  // how much of the line ahead of the plane is under the card, and how much is on screen at all, in pixels
  const look = () => { const q = g.plane, r = document.querySelector('.card').getBoundingClientRect(); let under = 0, all = 0, last = null; const pts = []; for (let s = q.drive.s; s < q.drive.path.length; s += 6) { const a = q.drive.path.at(s); pts.push([a.x, a.z]); }
    for (const [x, y] of v.onScreen(pts)) { if (last && x > 0 && y > 60 && x < innerWidth && y < innerHeight - 90) { const d = Math.min(60, Math.hypot(x - last[0], y - last[1])); all += d; if (x > r.left && x < r.right && y > r.top && y < r.bottom) under += d; } last = [x, y]; } return [under, all]; };
  for (const cam of ['field', 't1', 'overhead', 'tower', 'runway']) { v.setCamera(cam); await wait(1200);
    for (const q of g.world.planes.filter((x) => ['taxiOut', 'taxiIn'].includes(x.phase) && x.routed && x.drive).slice(0, 5)) { g.select(q.id); await wait(900); if (!g.plane?.drive || !['taxiOut', 'taxiIn'].includes(g.plane.phase)) continue; const [under, all] = look(); if (all > 30) out.push([cam, q.id, Math.round(under), Math.round(all)]); }
    g.select(null); }
  return out;
});
const bad = rows.filter((r) => r[2] > 12); for (const r of bad) console.log('HIDDEN', r.join(' ')); console.log(`${ap} ${w}: ${rows.length} looks, ${bad.length} with some of the route under the card`); await b.close();
