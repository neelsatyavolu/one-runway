// The music against the radio, in the game as it is played (the browser's own output is muted): node tools/music.mjs <san|sfo> [seconds] [base] [shift]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [at = 'san', long = '50', base = 'http://localhost:5199', shift = 'open'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }), p = await b.newPage({ viewport: { width: 1000, height: 650 } }), bad = [];
p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('music')) bad.push(m.text()); }); p.on('pageerror', (e) => bad.push(String(e)));
await p.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false });
  const connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start, q = (window.heard = { rows: [], calls: [], tracks: [] });
  const tap = (n) => { const a = n.context.createAnalyser(); a.fftSize = 8192; connect.call(n, a); return a; };
  AudioNode.prototype.connect = function (to, ...r) {
    if (this instanceof AudioBufferSourceNode && this.buffer?.sampleRate === 32000) { q.tracks.push([+this.context.currentTime.toFixed(1), +this.buffer.duration.toFixed(0)]); q.music ??= tap(to); }
    if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) q.all ??= tap(this);
    return connect.call(this, to, ...r);
  };
  AudioBufferSourceNode.prototype.start = function (when = 0, from = 0, len = 0) { if (this.buffer?.sampleRate === 24000) q.calls.push([when, when + len]); return start.call(this, when, from, len || undefined); };
  const x = new Float32Array(8192), db = (a) => { if (!a) return -120; a.getFloatTimeDomainData(x); return 10 * Math.log10(x.reduce((n, v) => n + v * v, 0) / x.length + 1e-12); };
  setInterval(() => { if (q.all) q.rows.push([q.all.context.currentTime, db(q.music), db(q.all)]); }, 100);
});
await p.goto(`${base}/?airport=${at}&shift=${shift}&quality=low`); await p.waitForTimeout(6000); await p.mouse.click(500, 330); 
await p.waitForTimeout(Number(long) * 1000);
const { rows, calls, tracks } = await p.evaluate(() => ({ rows: heard.rows, calls: heard.calls, tracks: heard.tracks })), mid = (a) => a.sort((m, n) => m - n)[a.length >> 1]?.toFixed(1);
const talk = (t, pad = 0) => calls.some(([a, z]) => t > a - pad && t < z + pad), from = tracks[0]?.[0] ?? 0, run = rows.filter((r) => r[0] > from + 1);
const deep = run.filter((r) => talk(r[0]) && talk(r[0] - 0.8)), open = run.filter((r) => !talk(r[0], 4.5));
console.log(at, 'tracks', JSON.stringify(tracks), 'calls', calls.length, 'spoken', (100 * run.filter((r) => talk(r[0])).length / run.length).toFixed(0) + '%', 'music heard', (100 * run.filter((r) => r[1] > -60).length / run.length).toFixed(0) + '%');
console.log('  music while spoken', mid(deep.map((r) => r[1])), 'loudest', Math.max(...deep.map((r) => r[1])).toFixed(1), '| while clear', mid(open.map((r) => r[1])), '| everything: spoken', mid(deep.map((r) => r[2])), 'clear', mid(open.map((r) => r[2])));
console.log('  ' + run.filter((_, i) => i % 10 === 0).map((r) => (talk(r[0]) ? '*' : '') + Math.round(r[1])).join(' ')); console.log('  errors', bad.slice(0, 4));
await p.screenshot({ path: process.env.SHOT ?? '/dev/null', type: 'png' }).catch(() => {}); await b.close();
