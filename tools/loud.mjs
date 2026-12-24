// Measures the sound a player would get: level (RMS) and peak at the output, by view and moment.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const sfo = process.env.AIRPORT === 'ksfo'; let bad = 0; p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
await p.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...r) {
    if (to === this.context.destination) { const a = window.meter = this.context.createAnalyser(); a.fftSize = 32768; connect.call(this, a); }
    return connect.call(this, to, ...r);
  };
});
await p.goto('http://localhost:5199/?test&quality=low&' + (sfo ? 'airport=sfo&shift=sfo-rush' : 'shift=bay-breeze')); await p.waitForFunction('window.one?.game', null, { timeout: 40000 });
await p.mouse.click(500, 400);
const measure = async (name, ms = 2500) => {
  const r = await p.evaluate(async (ms) => { const d = new Float32Array(meter.fftSize); let peak = 0, sum = 0, n = 0; const end = performance.now() + ms;
    while (performance.now() < end) { await new Promise((k) => setTimeout(k, 300)); meter.getFloatTimeDomainData(d); for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; } }
    return { state: meter.context.state, db: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1), peak: +peak.toFixed(3), clipped: peak >= 1 }; }, ms);
  console.log(name.padEnd(26), JSON.stringify(r)); };
await measure('tower, as it opens');
for (const [name, x, y, z, far, yaw] of (sfo ? [['at a gate', 1180, 3, 1130, 30, 1.5], ['by the road', 400, 3, 1550, 25, 0], ['by the bay', 3650, 3, 0, 25, 1.6], ['high up', 1700, 3, 450, 900, 1.5]] : [['at a gate', 1300, 3, 250, 30, 1.5], ['by the road', 1250, 3, 440, 25, 0], ['by the bay', 600, 3, 690, 25, 1.6], ['high up', 1300, 3, 0, 900, 1.5]])) { await p.evaluate(`one.view.cameras.recall({x:${x},y:${y},z:${z},far:${far},yaw:${yaw},tilt:${name === 'high up' ? 0.9 : 0.12},fov:45})`); await p.waitForTimeout(2200); await measure(name, 1500); }
await p.evaluate("one.view.setCamera('tower')");
for (let i = 0; i < 400 && !(await p.evaluate("one.game.world.planes.some((q) => q.phase === 'roll' && q.v > 25)")); i++) await p.evaluate('one.skip(1)');
const id = await p.evaluate("one.game.world.planes.find((q) => q.phase === 'roll')?.id"); console.log('rolling', id);
await measure('tower, takeoff roll', 3000);
await p.evaluate(`one.game.select('${id}'); one.view.setCamera('follow', '${id}')`); await p.waitForTimeout(1200); await measure('follow, takeoff', 2500);
await p.keyboard.press('Space'); await p.waitForTimeout(800); await measure('paused', 1200); await p.keyboard.press('Space');
await p.keyboard.press('v'); await p.waitForTimeout(500); await measure('muted', 1200);
console.log('errors', bad); await b.close();
