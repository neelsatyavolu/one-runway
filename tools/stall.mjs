// Does the airport still open when a download hangs, a server refuses one, or the script is not there yet? node tools/stall.mjs   (the built site on 5211)
import { chromium } from 'playwright';
const at = `http://localhost:${process.env.PORT ?? 5211}/`, b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const CASES = { nothing: [], 'one hangs': [/land\.bin/, 'hang'], 'a model hangs': [/b738.*flam/, 'hang'], 'one refused': [/near\.webp/, 503], 'script missing': [/assets\/index.*\.js/, 404], 'world script missing': [/assets\/(?!index).*\.js/, 404] };
await Promise.all(Object.entries(CASES).map(async ([name, [what, how]]) => {
  const c = await b.newContext({ viewport: { width: 1000, height: 700 } }), p = await c.newPage(); let hit = 0;
  if (what) await p.route(what, (r) => { if (hit++) return r.continue(); return how === 'hang' ? undefined : r.fulfill({ status: how, body: '' }); });
  const t = Date.now(); await p.goto(at, { waitUntil: 'commit' }); const shown = await p.waitForSelector('.shift', { timeout: 60000 }).then(() => (Date.now() - t) / 1000, () => null);
  await p.locator('.shift').first().click(); const played = await p.waitForSelector('#hud .board, #hud .ribbon', { timeout: 60000 }).then(() => (Date.now() - t) / 1000, () => null), three = await p.evaluate(() => !document.querySelector('#stage canvas').getContext('2d'));
  console.log(shown && played && three && (hit > 1 || !what) ? 'ok ' : 'BAD', name, 'title', shown, 's, airport', played, 's, asked', hit); await c.close();
}));
await b.close();
