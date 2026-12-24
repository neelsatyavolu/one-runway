// A beginner at San Francisco who does only what the lesson says, with the mouse. node tools/learn-sfo.mjs [width] [height]
import { chromium } from 'playwright';
const w = Number(process.argv[2] ?? 1440), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: w, height: Number(process.argv[3] ?? 900) } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', (e.stack ?? e.message).slice(0, 600)); });
await p.goto('http://localhost:5199/?airport=sfo&shift=sfo-golden-hour&test&teach&quality=low'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 }); await p.waitForTimeout(1500);
const seen = [], done = new Set(); let was = '', idle = 0;
for (let i = 0; i < 620; i++) {
  const c = await p.evaluate("(()=>{const e=document.querySelector('.coach');return e?{on:!e.hidden,title:e.querySelector('b').textContent,body:e.querySelector('span').textContent,t:Math.round(one.game.world.time),over:one.game.world.over}:null})()"); if (!c || c.over) break;
  if (c.title && c.title !== was) { was = c.title; seen.push(`${c.t}s ${c.title}: ${c.body.slice(0, 70)}`); await p.waitForTimeout(250); await p.screenshot({ path: `shots/sfo-learn-${w}-${seen.length}.png` }); }
  const id = c.body.match(/^[A-Z]{3}\d+/)?.[0];
  if (c.on && c.title === 'Two runways cross two others') { const s = p.locator('.strip').first(); if (await s.isVisible().catch(() => false)) await s.click({ timeout: 1500 }).catch(() => {}); else await p.locator('.board .fold').click().catch(() => {}); }
  else if (id && (await p.evaluate(`!!one.game.world.plane('${id}')`))) {
    if ((await p.evaluate('one.game.selected')) !== id) { const s = p.locator(`.strip[data-plane="${id}"]`); if (!(await s.isVisible().catch(() => false))) await p.locator('.board .fold').click().catch(() => {}); await s.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(120); }
    const hint = p.locator('.card .cmd.hint-me'); if (await hint.count()) { await hint.first().click({ timeout: 1500 }).then(() => done.add(c.title), () => {}); idle = 0; } else idle++;
  }
  await p.evaluate('one.skip(1, false)'); await p.waitForTimeout(40);
}
console.log(seen.join('\n')); console.log(w, 'lessons', seen.length, 'followed', [...done].join(' | '), 'errors', bad, JSON.stringify(await p.evaluate('({t:one.game.world.time|0,over:one.game.world.over,...one.game.world.stats})'))); await b.close();
