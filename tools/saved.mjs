// Puts an open shift away and takes it out again after a reload: node tools/saved.mjs [folder for pictures]
import { chromium } from 'playwright';
const out = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const look = `JSON.stringify([one.game.world.clock.toFixed(1), Math.round(one.game.world.score), one.game.world.planes.map((p) => [p.id, p.phase, p.x.toFixed(1), p.z.toFixed(1)])])`;
await Promise.all([['san', 1440, 900], ['sfo', 1000, 700], ['atl', 390, 844]].map(async ([airport, width, height]) => {
  const p = await (await b.newContext({ viewport: { width, height } })).newPage(), name = `${airport} ${width}`; p.on('pageerror', (e) => console.log('ERROR', name, e.message)); p.on('console', (m) => { if (m.type() === 'warning' && /shift/.test(m.text())) console.log('WARN', name, m.text()); });
  const shot = (what) => out && p.screenshot({ path: `${out}/saved-${airport}-${width}-${what}.png` });
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${airport}&test&quality=low&shift=open-shift`); await p.waitForFunction('window.one?.game && !one.game.demo', null, { timeout: 60000 });
  await p.evaluate('one.skip(500)'); await p.keyboard.press('Space'); await p.waitForTimeout(700); await shot('pause');
  const before = await p.evaluate(look); await p.getByRole('button', { name: 'Save and leave' }).click(); await p.locator('.title').waitFor(); await shot('title');
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${airport}&test&quality=low`); await p.getByRole('button', { name: /^Continue/ }).click();
  await p.waitForFunction('window.one?.game && !one.game.demo', null, { timeout: 60000 }); await p.evaluate('one.game.paused = true');
  const after = await p.evaluate(look), [c0, s0, l0] = JSON.parse(before), [c1, s1, l1] = JSON.parse(after), same = l1.filter((q) => l0.some((r) => r[0] === q[0])).length;
  console.log(c1 - c0 >= 0 && c1 - c0 < 3 && s1 >= s0 - 50 && same >= l0.length - 1 ? 'ok' : 'BAD', name, 'clock', c0, c1, 'score', s0, s1, 'planes', l0.length, same);
  await p.evaluate('one.game.paused = false; one.skip(120)'); await shot('on');
}));
await b.close();
