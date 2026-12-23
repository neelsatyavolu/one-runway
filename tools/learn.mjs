// A beginner who does only what the lesson says, with the mouse. Checks that every lesson comes, names a plane, and can be followed. node tools/learn.mjs [width] [height]
import { chromium } from 'playwright';
const w = Number(process.argv[2] ?? 1440), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: Number(process.argv[3] ?? (w < 500 ? 844 : 900)) } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', (e.stack ?? e.message).slice(0, 900)); });
await p.goto('http://localhost:5199/?test&teach&quality=low'); await p.waitForSelector('.shifts', { timeout: 40000 }); await p.waitForTimeout(1500); await p.locator('.shift').first().click(); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.waitForTimeout(1200);
const seen = []; let was = '', shown = 0;
for (let i = 0; i < 420 && !(await p.evaluate('!!one.game.world.over')); i++) {
  const c = await p.evaluate("(()=>{const e=document.querySelector('.coach');return e?{on:!e.hidden,title:e.querySelector('b').textContent,body:e.querySelector('span').textContent,t:Math.round(one.game.world.time)}:null})()"); if (!c) break;
  if (c.on && c.title !== was) { was = c.title; shown = c.t; seen.push(`${c.t}s ${c.title}: ${c.body.slice(0, 60)}`); await p.waitForTimeout(250); await p.screenshot({ path: `shots/learn-${w}-${seen.length}.png` }); }
  if (c.on || (await p.locator('.card .cmd.hint-me').count())) { // on a phone the lesson steps aside for the card, and its button stays outlined
    const id = c.body.match(/^[A-Z]{3}\d+/)?.[0], pick = id ? p.locator(`.strip[data-plane="${id}"]`) : p.locator('.strip').first();
    if (c.title === 'You have the tower') { if (await pick.count()) await pick.click({ timeout: 1500 }).catch(() => {}); }
    else if (id) {
      if ((await p.evaluate('one.game.selected')) !== id) { if (!(await pick.isVisible().catch(() => false))) await p.locator('.board .fold').click().catch(() => {}); await pick.click({ timeout: 1500 }).catch(() => { bad++; console.log('cannot pick', id); }); await p.waitForTimeout(250); }
      const hint = p.locator('.card .cmd.hint-me'); if (!(await hint.count())) console.log('nothing outlined', c.title, id, c.t);
      else { const f = c.title === 'Find the gap' ? await p.evaluate(`one.fit('${id}')`) : { ok: true }; if (f?.ok) { if ((await hint.first().getAttribute('aria-expanded')) !== 'true') await hint.first().click({ timeout: 1500 }).catch(async (e) => { if (!(await hint.count())) return; /* the plane began its turn just then */ bad++; console.log('cannot press', c.title, e.message.slice(0, 1200)); }); await p.waitForTimeout(150); const m = p.locator('.card .menu > button').first(); if (await m.count()) await m.click({ timeout: 1500 }).catch(() => {}); } }
    } else if (c.title === 'A quiet minute') await p.locator('.tools button').first().click({ timeout: 1500 }).catch(() => { bad++; console.log('no speed button'); });
    else if (c.title !== 'Make your own gaps') { bad++; console.log('no plane named', c.title); }
  }
  if (process.env.SAY && i % 10 === 0) { console.log(i, await p.evaluate("(()=>{const g=one.game,e=document.querySelector('.coach');return [g.world.time|0,g.selected,g.world.plane(g.selected)?.phase,!!g.menu,e?.hidden,e?.querySelector('b').textContent,document.querySelectorAll('.card .cmd.hint-me').length].join(' ')})()")); }
  await p.evaluate('one.skip(1, false)'); await p.waitForTimeout(60);
}
console.log(seen.join('\n')); console.log(w, 'lessons', seen.length, 'errors', bad, JSON.stringify(await p.evaluate('({t:one.game.world.time|0,over:one.game.world.over,score:one.game.world.score,...one.game.world.stats})'))); await b.close();
