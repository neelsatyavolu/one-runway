// What each part of the picture costs: the graphics time saved by hiding it. AIRPORT=ksfo node tools/where.mjs [quality] [views]
import { chromium } from 'playwright';
const [q = 'high', views = 'field,t1,overhead'] = process.argv.slice(2), sfo = /sfo/.test(process.env.AIRPORT ?? '');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?${sfo ? 'airport=sfo&shift=sfo-golden-hour' : 'shift=bay-breeze'}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && window.one.game && !one.game.demo', null, { timeout: 60000 });
await p.evaluate('one.skip(300); one.game.paused = true');
for (const v of views.split(',')) {
  await p.evaluate(`one.view.setCamera('${v}', null)`); await p.waitForTimeout(2300);
  const out = await p.evaluate(`(() => { const v = one.view, r = v.renderer, gl = r.getContext(), px = new Uint8Array(4), end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let shade = false; const time = (n = 16) => { const t = []; for (let i = 0; i < n; i++) { end(); r.shadowMap.needsUpdate = shade; const s = performance.now(); r.render(v.scene, v.camera); end(); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[n >> 2]; };
    const parts = []; const tris = (o) => { let n = 0; o.traverseVisible((m) => { if (m.geometry) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3 * (m.isInstancedMesh ? m.count : 1); } }); return n; };
    const name = (o) => o.name || o.type + ':' + (o.material?.name || o.material?.customProgramCacheKey?.().slice(0, 24) || '') + (o.children.length ? '(' + o.children.length + ')' : ''); time(8); const whole = time(40); shade = true; const shaded = time(20); shade = false;
    for (const o of v.scene.children) { if (!o.visible) continue; o.visible = false; const t = time(); o.visible = true; parts.push([name(o), +(whole - t).toFixed(2), Math.round(tris(o) / 1000)]); }
    return { whole: +whole.toFixed(2), shadow: +(shaded - whole).toFixed(2), parts: parts.sort((a, b) => b[1] - a[1]).slice(0, 14) }; })()`);
  console.log(v, 'whole', out.whole, 'ms, and shadows', out.shadow, 'ms'); for (const [n, t, k] of out.parts) console.log('  ', String(t).padStart(6), 'ms', String(k).padStart(6), 'k tri ', n);
}
await b.close();
