// Where the processor's time goes in play, and what sits on the graphics card. AIRPORT=ksfo node tools/cpu.mjs [quality] [view]
import { chromium } from 'playwright';
const [q = 'high', view = 'field'] = process.argv.slice(2), sfo = /sfo/.test(process.env.AIRPORT ?? '');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.addInitScript(() => { // count what is sent to the graphics card
  const G = WebGL2RenderingContext.prototype, m = (window.gpu = { buffers: 0, textures: 0 }), size = new WeakMap(); let bound = {};
  const bind = G.bindBuffer; G.bindBuffer = function (t, x) { bound[t] = x; return bind.call(this, t, x); };
  const data = G.bufferData; G.bufferData = function (t, d, ...r) { const n = typeof d === 'number' ? d : d?.byteLength ?? 0; const x = bound[t]; if (x) { m.buffers += n - (size.get(x) ?? 0); size.set(x, n); } return data.call(this, t, d, ...r); };
  const bytes = { 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8c3a: 4, 0x8e8c: 1, 0x8e8d: 1, 0x93b0: 1, 0x93d0: 1, 0x8c4d: 0.5, 0x83f0: 0.5, 0x83f3: 1, 0x9278: 1, 0x9279: 1, 0x9274: 0.5, 0x9275: 0.5, 0x8d70: 16, 0x823c: 8, 0x8058: 4, 0x8c43: 4 };
  const live = (window.live = new Map()), on = {}, bt = G.bindTexture; let unit = 0; const at = G.activeTexture; G.activeTexture = function (u) { unit = u; return at.call(this, u); };
  G.bindTexture = function (t, x) { on[unit + ' ' + t] = x; return bt.call(this, t, x); };
  const note = (t, w, h, d, levels, f) => { const x = on[unit + ' ' + t]; if (x) live.set(x, [w, h, d, levels, f.toString(16), Math.round((w * h * d * (bytes[f] ?? 4) * (levels > 1 ? 4 / 3 : 1)) / 1e5) / 10]); };
  const st = G.texStorage2D; G.texStorage2D = function (t, levels, f, w, h) { note(t, w, h, t === 0x8513 ? 6 : 1, levels, f); return st.call(this, t, levels, f, w, h); };
  const s3 = G.texStorage3D; G.texStorage3D = function (t, levels, f, w, h, d) { note(t, w, h, d, levels, f); return s3.call(this, t, levels, f, w, h, d); };
  const ti = G.texImage2D; G.texImage2D = function (t, l, f, w, h, ...r) { if (!l && typeof h === 'number' && r.length > 2) note(t, w, h, 1, 1, f); return ti.call(this, t, l, f, w, h, ...r); };
  const dt = G.deleteTexture; G.deleteTexture = function (x) { live.delete(x); return dt.call(this, x); };
  const rs = G.renderbufferStorageMultisample; G.renderbufferStorageMultisample = function (t, n, f, w, h) { live.set({}, [w, h, 'x' + n, 1, 'buffer ' + f.toString(16), Math.round((w * h * n * (bytes[f] ?? 4)) / 1e5) / 10]); return rs.call(this, t, n, f, w, h); };
});
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?${sfo ? 'airport=sfo&shift=sfo-rush' : 'shift=bay-breeze'}&test&quality=${q}`); await p.waitForFunction('window.one?.view?.renderer && window.one.game && !one.game.demo', null, { timeout: 60000 });
await p.evaluate('one.skip(400)'); await p.evaluate(`one.view.setCamera('${view}', null)`); await p.waitForTimeout(2500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Performance.enable');
const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])), m0 = await metric();
await p.evaluate('window.n=0;(function f(){n++;requestAnimationFrame(f)})()'); await cdp.send('Profiler.start'); await p.waitForTimeout(10000); const { profile } = await cdp.send('Profiler.stop'), m1 = await metric(), n = await p.evaluate('n');
const self = new Map(), node = new Map(profile.nodes.map((x) => [x.id, x])), dt = profile.timeDeltas; profile.samples.forEach((id, i) => { const f = node.get(id).callFrame, k = `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + dt[i]); });
const per = (k) => ((1000 * (m1[k] - m0[k])) / n).toFixed(2); console.log(`${n} frames in 10 s at a quarter of the speed. A frame: script ${per('ScriptDuration')} ms, layout ${per('LayoutDuration')}, style ${per('RecalcStyleDuration')}, all tasks ${per('TaskDuration')}`);
for (const [k, v] of [...self].filter(([k]) => !/^\((idle|program)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 26)) console.log((v / 1000 / n).toFixed(3).padStart(7), 'ms', k);
// and with all that each one calls, a frame: from the outside in
const up = new Map(); for (const x of profile.nodes) for (const c of x.children ?? []) up.set(c, x.id); const all = new Map(), label = (id) => { const f = node.get(id).callFrame; return `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; };
profile.samples.forEach((id, i) => { const been = new Set(); for (let k = id; k !== undefined; k = up.get(k)) { const l = label(k); if (!been.has(l)) { been.add(l); all.set(l, (all.get(l) ?? 0) + dt[i]); } } });
console.log('with what they call:'); for (const [k, v] of [...all].filter(([k]) => !/^\((root|idle|program)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 44)) console.log((v / 1000 / n).toFixed(2).padStart(7), 'ms', k);
const g = await p.evaluate('({ ...gpu, live: [...live.values()] })'), kept = g.live.sort((a, b) => b[5] - a[5]); console.log('on the card: textures', kept.reduce((n, x) => n + x[5], 0).toFixed(0), `MB in ${kept.length}, meshes`, (g.buffers / 1e6).toFixed(0), 'MB'); console.log(kept.slice(0, 26).map((x) => x.join(' ')).join('\n'));
await b.close();
