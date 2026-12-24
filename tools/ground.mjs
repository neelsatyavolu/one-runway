// What the ground alone costs the graphics card, view by view, and a picture of each to compare. node tools/ground.mjs <sfo|san> [folder for pictures] [tag]
import { chromium } from 'playwright';
const [ap = 'sfo', dir, tag = 'now'] = process.argv.slice(2), sfo = ap === 'sfo';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 900)); });
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${ap}&test&quality=high&shift=${process.env.SHIFT ?? (sfo ? 'sfo-rush' : 'bay-breeze')}`); await p.waitForFunction('window.one?.game && !one.game.demo && one.view.scene', null, { timeout: 60000 });
await p.evaluate("one.skip(300); one.game.paused = true; document.getElementById('hud').style.display = 'none'; document.getElementById('labels').style.display = 'none'");
const out = [];
for (const v of ['field', 't1', 'overhead', 'runway', 'down', 'bay']) {
  if (v === 'down') await p.evaluate(sfo ? 'one.view.recall({x:1700,y:0,z:560,far:60,yaw:.6,tilt:.5,fov:45})' : 'one.view.recall({x:1400,y:0,z:160,far:60,yaw:.6,tilt:.5,fov:45})'); else if (v === 'bay') await p.evaluate(sfo ? 'one.view.recall({x:3000,y:0,z:300,far:900,yaw:-1.4,tilt:.25,fov:45})' : 'one.view.recall({x:900,y:0,z:900,far:900,yaw:.3,tilt:.25,fov:45})'); else await p.evaluate(`one.view.setCamera('${v}', null)`);
  await p.waitForTimeout(1800); if (dir) await p.screenshot({ path: `${dir}/${tag}-${ap}-${v}.png` });
  out.push(`${v} ` + await p.evaluate(() => { const w = one.view, r = w.renderer, g = r.getContext(), px = new Uint8Array(4), end = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); let land; w.scene.traverse((o) => { if (o.material?.customProgramCacheKey?.() === 'land' || o.name === 'land' || /land/.test(o.material?.name ?? '')) land ??= o; }); land ??= w.scene.children.find((o) => o.isMesh && o.renderOrder === 1 && o.geometry.index?.count > 4e5);
    const time = () => { const t = []; for (let i = 0; i < 40; i++) { end(); const s = performance.now(); for (let k = 0; k < 3; k++) r.render(w.scene, w.camera); end(); t.push((performance.now() - s) / 3); } return t.sort((a, b) => a - b)[8]; };
    r.shadowMap.needsUpdate = false; const all = time(); land.visible = false; const without = time(); land.visible = true; return `${(all - without).toFixed(2)} of ${all.toFixed(2)}`; }));
}
console.log(ap, tag, 'ms:', out.join(' | ')); await b.close();
