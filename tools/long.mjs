// Does a long open shift get slower or heavier? Work per frame, memory and page size after each stretch. node tools/long.mjs [airport] [hours]
import { chromium } from 'playwright';
const [a = 'sfo', hours = '6'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), c = await p.context().newCDPSession(p); p.on('pageerror', (e) => console.log('pageerror', e.message)); await c.send('Performance.enable'); await c.send('HeapProfiler.enable');
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=open-shift&test&quality=low`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.evaluate('one.game.world.scenario.lives = Infinity');
const read = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
for (let h = 0; h <= +hours; h += +hours / 3) {
  if (h) for (let i = 0; i < +hours * 4; i++) await p.evaluate('one.skip(300)');
  await p.evaluate('one.game.paused = false'); await p.waitForTimeout(1500); const x = await read(); await p.waitForTimeout(5000); const y = await read(); await p.evaluate('one.game.paused = true'); await c.send('HeapProfiler.collectGarbage'); const z = await read();
  console.log(a, `${h.toFixed(0)} h`, await p.evaluate("(() => { const w = one.game.world, g = one.view.renderer.info; return `planes ${w.planes.length}, events ${w.events.length}, uses ${w.uses.length}, radio ${w.radio.length}, geometries ${g.memory.geometries}, textures ${g.memory.textures}, over ${w.over}`; })()"), `script ${((y.ScriptDuration - x.ScriptDuration) * 200).toFixed(0)} ms/s, style+layout ${((y.RecalcStyleDuration + y.LayoutDuration - x.RecalcStyleDuration - x.LayoutDuration) * 200).toFixed(0)} ms/s, heap ${(z.JSHeapUsedSize / 1e6).toFixed(0)} MB, nodes ${z.Nodes}, listeners ${z.JSEventListeners}`);
}
await b.close();
