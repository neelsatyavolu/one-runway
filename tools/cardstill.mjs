// Does the card hold still once it is open, 150 ms after a plane is picked from the list? node tools/cardstill.mjs [airport] [shift] [width]
import { chromium } from 'playwright';
const [a = 'atl', id = 'atl-bank', w = '1440'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +w < 1200 ? 700 : 900 } });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${id}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.evaluate('one.skip(420); one.game.paused = false'); await p.waitForTimeout(1200);
let sum = 0, n = 0, late = 0;
for (let k = 0; k < 10; k++) {
  const r = await p.evaluate(`(async () => { const s = [...document.querySelectorAll('.strip')], el = s[${k} % s.length]; if (!el) return null; const id = el.dataset.plane; el.click(); const out = []; let last = '', t0 = performance.now(), moved = 0, end = 0, hops = [];
    while (performance.now() - t0 < 2600) { await new Promise(requestAnimationFrame); const c = document.querySelector('.card'); if (c.hidden) continue; const m = (c.style.transform.match(/-?[\\d.]+/g) ?? [0, 0]).map(Number), t = performance.now() - t0; if (last) { const d = Math.hypot(m[0] - last[0], m[1] - last[1]); if (t > 150) moved += d; if (d > 0.3 && t > 150) { end = t; if (!hops.length || t - hops.at(-1)[0] > 200) hops.push([Math.round(t), Math.round(m[0]), Math.round(m[1])]); else hops.at(-1)[0] = Math.round(t); } } last = m; }
    const q = one.game.world.plane(id); return { id, phase: q?.phase, moved: Math.round(moved), end: Math.round(end), hops, last }; })()`);
  if (!r) continue; n++; sum += r.moved; if (r.moved > 3) late++; console.log(`${r.id.padEnd(8)} ${String(r.phase).padEnd(9)} moved ${String(r.moved).padStart(5)} px, still after ${r.end} ms ${JSON.stringify(r.hops)}`);
}
console.log(`${a} ${w}: ${Math.round(sum / n)} px each, ${late} of ${n} moved more than 3 px once open`); await b.close();
