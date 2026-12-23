// The results sheet at three widths, after a whole shift. node tools/results.mjs [shift] [seconds]
import { chromium } from 'playwright';
const [shift = 'open-shift', secs = '2400'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const w of [1440, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(`http://localhost:5199/?shift=${shift}&test`); await p.waitForFunction(() => window.one?.game && !document.querySelector('.loading'), null, { timeout: 40000 });
  await p.evaluate(`one.skip(${secs})`); for (let i = 0; i < 12 && !(await p.evaluate('!!one.game.world.over')); i++) await p.evaluate('one.skip(900)'); await p.waitForTimeout(1500);
  console.log(w, await p.evaluate("(()=>{const l=document.querySelector('.long');return l?{room:l.clientWidth,strip:l.scrollWidth}:'no sheet'})()"));
  await p.screenshot({ path: `shots/f${w === 1440 ? 0 : 1}.png` }); await p.close();
}
await b.close();
