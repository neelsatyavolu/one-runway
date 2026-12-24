// Folds the runway strip and brings it back; then checks that the card goes away once something on it is pressed, and that Follow goes on without it.
import { chromium } from 'playwright';
const shots = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }); let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name, more); };
await Promise.all([[1440, 900, 'sfo-golden-hour'], [1000, 760, 'bay-breeze'], [390, 844, 'sfo-golden-hour']].map(async ([width, height, shift]) => {
  const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => check('no errors', false, e.message));
  const open = async () => { await p.goto(`http://localhost:5199/?airport=${shift.startsWith('sfo') ? 'sfo' : 'san'}&shift=${shift}&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 50000 }); await p.waitForTimeout(800); };
  await open(); await p.evaluate('one.skip(200)'); await p.waitForTimeout(500);
  const say = (k, ...a) => check(`${width} ${k}`, ...a), fold = p.locator('.ribbon .fold'), tall = () => p.evaluate("getComputedStyle(document.querySelector('.ribbon')).height"), card = () => p.locator('.card').isVisible(), pic = (n) => shots && p.screenshot({ path: `${shots}/fold-${width}-${n}.png` });
  const was = await tall(); await pic('open'); await fold.click(); await p.waitForTimeout(400); say('folds', (await tall()) === '32px' && !(await p.locator('.ribbon canvas').isVisible()), `${was} > ${await tall()}`); await pic('shut');
  await open(); say('stays folded after a reload', (await tall()) === '32px'); await p.evaluate('one.skip(200)');
  await p.keyboard.press('l'); await p.waitForTimeout(300); say('L brings it back', (await tall()) === was && await p.locator('.ribbon canvas').isVisible());
  // an order closes the card
  const order = await p.evaluate(`(()=>{const g=one.game;for(const q of g.world.planes){g.select(q.id);const c=g.commands().find(k=>!k.opens&&!k.danger);if(c)return[q.id,c.id]}})()`); await p.waitForTimeout(400);
  await p.locator(`.card .cmd[data-id="${order[1]}"]`).click(); await p.waitForTimeout(300); say('an order closes the card', !(await card()), order.join(' '));
  // Follow closes it and goes on; a new order leaves the camera alone; the Follow button up top lets go
  const id = await p.evaluate("one.game.world.planes.find(q=>q.arrival&&['pattern','final'].includes(q.phase)).id"), on = () => p.evaluate(`one.view.following==='${id}'`), mode = await p.evaluate('one.view.mode');
  await p.evaluate(`one.game.select('${id}')`); await p.waitForTimeout(400); await p.locator('.card footer button').first().click(); await p.waitForTimeout(1500); say('Follow closes the card and follows', !(await card()) && await on()); await pic('follow');
  await p.evaluate(`one.game.select('${id}')`); await p.waitForTimeout(300); const c = p.locator('.card .cmd:not([aria-expanded])').first(); const what = await c.getAttribute('data-id'); await c.click(); await p.waitForTimeout(400); say('an order while following keeps following', !(await card()) && await on(), what);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); say('Escape lets go, back to the view before', (await p.evaluate('one.view.mode')) === mode);
  await p.evaluate(`one.game.select('${id}')`); await p.waitForTimeout(300); await p.locator('.card footer button').first().click(); await p.waitForTimeout(400); const top = p.locator('.views button[aria-label="Follow view"]'); await top.click(); await p.waitForTimeout(300); say('so does Follow at the top', !(await on()) && await top.isDisabled());
  await p.close();
}));
console.log(bad ? `${bad} BAD` : 'all good'); await b.close();
