// How many corners the card works out for each kind of shape, against how few there are: shapes that do not share corners, or list them in a poor order. node tools/corners.mjs   (AIRPORT=ksfo for San Francisco)
import { chromium } from 'playwright';
const sfo = /sfo/.test(process.env.AIRPORT ?? ''), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.route('**/src/render/scene.ts*', async (r) => { const a = await r.fetch(), t = await a.text(), u = t.replace(/\(o\) => shed\(o\)\);/, '(o) => { globalThis.count(o); shed(o); });'); if (u === t) console.log('nothing to hold on to'); await r.fulfill({ response: a, body: u }); });
await p.addInitScript(() => {
  globalThis.rows = [];
  // a card keeps the last few corners it worked out: 32 of them here
  const run = (ix, n) => { const at = new Map(); let made = 0; for (let i = 0; i < n; i++) { const v = ix ? ix[i] : i, w = at.get(v); if (w === undefined || made - w > 32) { made++; at.set(v, made); } } return made; };
  globalThis.count = (o) => o.traverse((m) => {
    if (!m.isMesh) return; const g = m.geometry, n = g.index?.count ?? g.attributes.position?.count ?? 0; if (!n || (g.index && !g.index.array.length)) return;
    const s = new Set(), all = Object.values(g.attributes).filter((a) => !a.isInstancedBufferAttribute && a.array?.length), c = g.attributes.position.count;
    for (let v = 0; v < c; v++) { let k = ''; for (const t of all) for (let j = 0; j < t.itemSize; j++) k += Math.round(t.getComponent(v, j) * 500) + ','; s.add(k); }
    globalThis.rows.push([[].concat(m.material)[0].customProgramCacheKey?.().slice(0, 14) + (g.index ? '' : ' (no list)') + (m.isInstancedMesh ? ' each' : ''), n / 3, run(g.index?.array, n), s.size, all.reduce((t, a) => t + a.itemSize * a.array.BYTES_PER_ELEMENT, 0)]);
  });
});
await p.goto(`http://localhost:5199/?airport=${sfo ? 'sfo' : 'san'}&test&quality=high&shift=${sfo ? 'sfo-rush' : 'bay-breeze'}`); await p.waitForFunction('window.one?.game && !one.game.demo && one.view.scene', null, { timeout: 60000 });
const by = new Map(); for (const [k, t, m, d, w] of await p.evaluate('rows')) { const r = by.get(k) ?? [0, 0, 0, 0, w]; by.set(k, [r[0] + 1, r[1] + t, r[2] + m, r[3] + d, w]); }
console.log(sfo ? 'KSFO' : 'KSAN', 'shapes, triangles, corners worked out, different ones, a triangle, bytes a corner');
for (const [k, [n, t, m, d, w]] of [...by].sort((x, y) => y[1][2] - x[1][2]).slice(0, 24)) console.log(String(n).padStart(4), String(Math.round(t)).padStart(8), String(m).padStart(8), String(d).padStart(8), (m / t).toFixed(2), w, k);
await b.close();
