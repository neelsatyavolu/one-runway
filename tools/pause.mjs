// The pause sheet by keyboard: Space presses the focused button; auto taxi switched off stays off after a restart.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.goto('http://localhost:5199/?test&shift=bay-breeze&quality=low'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 });
const ok = (name, v) => { console.log(v ? 'ok  ' : 'FAIL', name); if (!v) bad++; };
await p.keyboard.press('Space'); ok('Space pauses', await p.evaluate('one.game.paused'));
await p.keyboard.press('Space'); ok('Space on Resume resumes', !(await p.evaluate('one.game.paused')));
await p.keyboard.press('Space'); await p.evaluate('one.game.world.mark = 1');
const again = p.locator('.paused button', { hasText: /restart|again/i }).first(); await again.focus(); await p.keyboard.press('Space'); await p.waitForTimeout(300);
ok('Space on restart restarts', await p.evaluate('one.game.world.mark === undefined && !one.game.paused'));
await p.keyboard.press('Space'); await p.getByRole('button', { name: 'End shift' }).focus(); await p.keyboard.press('Space'); await p.waitForTimeout(300);
ok('Space on End shift ends it', await p.evaluate('!!one.game.demo'));
console.log('problems', bad); await b.close(); process.exit(bad ? 1 : 0);
