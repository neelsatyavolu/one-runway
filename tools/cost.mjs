// What each part of the scene costs to draw: hides one at a time and measures. node tools/cost.mjs [view]
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:5199/?test&shift=bay-breeze&quality=high'); await p.waitForFunction('window.one?.game', null, { timeout: 40000 });
await p.evaluate(`one.skip(200)`); await p.evaluate(`one.view.setCamera('${process.argv[2] ?? 'tower'}')`); await p.waitForTimeout(3500);
const r = await p.evaluate(`(async () => {
  const v = one.view, gl = v.renderer.getContext(), px = new Uint8Array(4), draw = one.view.draw.bind(one.view); one.game.paused = true; v.draw = () => {};
  const time = () => { const t = []; for (let i = 0; i < 14; i++) { const a = performance.now(); v.renderer.render(v.scene, v.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[7]; };
  time(); const all = time(), out = [['everything', all, v.renderer.info.render.triangles]];
  const name = (o) => o.name || o.material?.customProgramCacheKey?.().slice(0, 14) || o.children.map((c) => c.material?.customProgramCacheKey?.().slice(0, 10)).filter(Boolean).slice(0, 2).join('+') || o.type;
  for (const o of v.scene.children) { if (!o.visible || o.isLight) continue; o.visible = false; const t = time(); out.push([name(o) + (o.isInstancedMesh ? ' x' + o.count : ''), all - t, out[0][2] - v.renderer.info.render.triangles]); o.visible = true; }
  v.renderer.shadowMap.autoUpdate = false; out.push(['shadows', all - time(), 0]); v.renderer.shadowMap.autoUpdate = true;
  return out.sort((a, b) => b[1] - a[1]).slice(0, 16).map((k) => k[0].padEnd(34) + k[1].toFixed(2) + ' ms  ' + k[2]).join('\\n'); })()`);
console.log(r); await b.close();
