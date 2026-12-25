// How the names over the planes behave in a crowd: node tools/tags.mjs [airport] [shift] [camera] [width]
// Watches 11 s, twenty looks a second, and counts tags that jump, lines that run through other tags or each other, tags lying on other planes.
import { chromium } from 'playwright';
const [a = 'atl', id = 'atl-bank', cam = 'overhead', w = '1440'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +w < 500 ? 844 : 900 } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${id}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.waitForTimeout(500);
await p.evaluate(`one.skip(480); one.view.setCamera('${cam}')`); await p.waitForTimeout(1500);
const out = await p.evaluate(`(async () => { const n = { frames: 0, tags: 0, jumps: 0, through: 0, cross: 0, covers: 0, long: 0, blink: 0, who: [] }, was = new Map(); let ms = 0;
  const cut = (a, b) => { const d = (p, q, r) => (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]); return d(a[0],a[1],b[0])*d(a[0],a[1],b[1]) < 0 && d(b[0],b[1],a[0])*d(b[0],b[1],a[1]) < 0; };
  for (let i = 0; i < 240; i++) { await new Promise((r) => setTimeout(r, 45)); n.frames++;
    const all = [...document.querySelectorAll('.tag:not([hidden])')].map((e) => { const m = e.style.transform.match(/-?[\\d.]+/g).map(Number), s = one.view.spot(e.dataset.plane); return s && { id: e.dataset.plane, x: m[0], y: m[1], w: e.offsetWidth, sx: s.x, sy: s.y }; }).filter(Boolean);
    const leads = all.map((t) => [[Math.min(t.x + t.w - 6, Math.max(t.x + 6, t.sx)), t.y > t.sy ? t.y : t.y + 24], [t.sx, t.sy]]); n.tags += all.length;
    all.forEach((t, i) => { const o = was.get(t.id); if (o && Math.hypot(t.x - t.sx - o[0], t.y - t.sy - o[1]) > 25) { n.jumps++; if (n.who.length < 4) n.who.push([t.id, one.game.world.plane(t.id)?.phase, i, ...[o[0], o[1], t.x - t.sx, t.y - t.sy, t.sx, t.sy].map(Math.round)].join(' ')); } n.long += Math.hypot(leads[i][0][0] - leads[i][1][0], leads[i][0][1] - leads[i][1][1]);
      all.forEach((q, j) => { if (i === j) return; const [x0, y0, x1, y1] = [q.x, q.y, q.x + q.w, q.y + 24]; if (cut(leads[i], [[x0, y0], [x1, y1]]) || cut(leads[i], [[x0, y1], [x1, y0]])) n.through++; if (j > i && cut(leads[i], leads[j])) n.cross++; if (q.sx > t.x && q.sx < t.x + t.w && q.sy > t.y && q.sy < t.y + 24) n.covers++; }); });
    for (const k of was.keys()) if (!all.some((t) => t.id === k)) n.blink++; was.clear(); for (const t of all) was.set(t.id, [t.x - t.sx, t.y - t.sy]); }
  return { ...n, tags: +(n.tags / n.frames).toFixed(1), long: +(n.long / n.tags).toFixed(0) }; })()`);
console.log(a, cam.padEnd(9), w, JSON.stringify(out)); await b.close();
