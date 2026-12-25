// Does everything fit at every window width? The top bar's end and shortened words in the folded list, from 340 to 1700 pixels. node tools/widths.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([['san', 'last-call'], ['sfo', 'sfo-red-eye'], ['atl', 'atl-storm']].map(async ([a, id]) => {
  const p = await b.newPage({ viewport: { width: 1700, height: 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${id}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.evaluate('one.skip(600); one.game.paused = false');
  const cut = new Map(), out = [];
  for (let w = 1700; w >= 340; w -= 20) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(260);
    const r = await p.evaluate(`(() => { const e = document.querySelector('.top .score').getBoundingClientRect(), seen = (x) => x.offsetWidth && x.scrollWidth > x.clientWidth + 1; return { over: Math.round(e.right - innerWidth), words: [...document.querySelectorAll('.board .state, .board .side, .board .num')].filter(seen).map((x) => x.textContent) }; })()`);
    if (r.over > -4) out.push(`${w}:${r.over}`); for (const t of r.words) cut.set(t, [...(cut.get(t) ?? []), w]);
  }
  console.log(`${a}: score past the edge at ${out.join(' ') || 'no width'}; shortened: ${[...cut].map(([t, w]) => `${t} (${w[0]} to ${w.at(-1)})`).join(', ') || 'nothing'}`);
}));
await b.close();
