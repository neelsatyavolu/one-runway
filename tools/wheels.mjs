// Do all of a plane's wheels stand on the ground? Measures every model at every level: how far the lowest point of the nose wheels and of each
// main wheel is from the ground, in centimetres.  node tools/wheels.mjs [worst allowed, cm]
import { chromium } from 'playwright';
const most = Number(process.argv[2] ?? 6), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }), p = await b.newPage();
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=sfo&test`); await p.waitForFunction('window.one', null, { timeout: 60000 });
const rows = await p.evaluate(async () => {
  const { loadModel } = await import('/src/render/modelFile.ts'), { TYPES } = await import('/src/sim/aircraft.ts'), out = [];
  for (const t of Object.values(TYPES)) for (const f of ['', '.hi']) for (const [level, g] of await loadModel(`/models/${t.id}${f}.flam`)) {
    const a = g.attributes.position, low = new Map(); let nose = Infinity, x0 = 1e9, x1 = -1e9; for (let i = 0; i < a.count; i++) { const z = a.getZ(i); x0 = Math.min(x0, z); x1 = Math.max(x1, z); }
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (y > 0.8) continue; if (Math.abs(z) < 1.2 && Math.abs(x) < 1.5) nose = Math.min(nose, y); else { const k = `${Math.round(x / 0.7)},${Math.round(z / 0.7)}`; low.set(k, Math.min(low.get(k) ?? 9, y)); } }
    // the foot of each wheel: lower than all round it
    const feet = [...low].filter(([k, y]) => { const [i, j] = k.split(',').map(Number); for (let d = -1; d <= 1; d++) for (let e = -1; e <= 1; e++) if ((d || e) && (low.get(`${i + d},${j + e}`) ?? 9) < y) return false; return y < 0.6; }).map(([k, y]) => { const [i, j] = k.split(',').map(Number); return [+(j * 0.7).toFixed(1), +(i * 0.7).toFixed(1), Math.round(y * 100)]; }).sort((q, r) => q[0] - r[0]);
    out.push({ t: t.id, level: f || level, base: t.wheelbase, nose: Math.round(nose * 100), feet, x0, x1 });
  }
  return out;
});
let bad = 0;
for (const r of rows) {
  const ys = [...(Number.isFinite(r.nose) ? [r.nose] : []), ...r.feet.filter((f) => Math.abs(f[0] - r.base) < 4 && Math.abs(f[1]) > 1 && f[2] < 40).map((f) => f[2])], off = ys.some((y) => Math.abs(y) > most); if (off) bad++;
  if (off || process.argv[3]) console.log(off ? 'BAD' : 'ok ', r.t, r.level, 'base', r.base, 'nose', r.nose, r.feet.map((f) => f.join('/')).join(' '));
}
console.log(bad ? `${bad} models stand badly` : `every wheel of ${rows.length} models is on the ground`); await b.close(); process.exit(bad ? 1 : 0);
