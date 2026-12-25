// What the longest frames are made of while somebody only watches, on a slowed processor. node tools/spikes.mjs [airport] [shift] [view] [slowdown]
import { chromium } from 'playwright';
const [a = 'sfo', id = 'sfo-rush', view = 'field', slow = '4'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 900 } }), c = await p.context().newCDPSession(p);
await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?airport=${a}&shift=${id}&test&quality=high`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 60000 }); await p.waitForTimeout(3000);
await p.evaluate(`one.skip(300); one.view.setCamera('${view}'); one.game.paused = false`); await p.waitForTimeout(3000); await c.send('Emulation.setCPUThrottlingRate', { rate: +slow }); await p.waitForTimeout(1000);
await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 250 }); await c.send('Profiler.start'); await p.waitForTimeout(14000); const { profile: r } = await c.send('Profiler.stop');
const N = new Map(r.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of r.nodes) for (const k of n.children ?? []) up.set(k, n.id);
const name = (id) => { const f = N.get(id).callFrame; return `${f.functionName || '?'}@${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; }, stack = (id) => { const s = []; for (let k = id; k; k = up.get(k)) s.push(name(k)); return [...new Set(s)]; };
// a frame: everything from one call of the frame's own function until it returns
const frames = []; let now = null; r.samples.forEach((s, i) => { const st = stack(s), d = r.timeDeltas[i + 1] ?? 0, on = st.some((f) => f.startsWith('frame@main')); if (!on) { if (now) frames.push(now); now = null; return; } now ??= { t: 0, by: {} }; now.t += d; for (const f of st) now.by[f] = (now.by[f] ?? 0) + d; });
frames.sort((x, y) => y.t - x.t); const mid = frames[frames.length >> 1], show = (f, n) => Object.entries(f.by).filter(([k]) => !/root|frame@main|three|chunk/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(1)} ${k}`).join(', ');
console.log(`${a} ${view} x${slow}: ${frames.length} frames, usual ${(mid.t / 1000).toFixed(1)} ms, longest ${frames.slice(0, 8).map((f) => (f.t / 1000).toFixed(0)).join(' ')}\n usual: ${show(mid, 12)}`);
for (const f of frames.slice(0, 5)) console.log(` ${(f.t / 1000).toFixed(0)} ms: ${show(f, 14)}`); await b.close();
