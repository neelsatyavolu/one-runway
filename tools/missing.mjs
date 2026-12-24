// Just after a release a server may not have a script yet. Does the page get over it? node tools/missing.mjs [page.html]  (after a build)
import { createServer } from 'node:http'; import { existsSync, readFileSync } from 'node:fs'; import { chromium } from 'playwright';
const page = process.argv[2] ?? 'dist/index.html', html = readFileSync(page, 'utf8'), KIND = { js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', html: 'text/html' };
const main = /src="\/(assets\/index-[^"]+\.js)"/.exec(html)[1], css = /href="\/(assets\/index-[^"]+\.css)"/.exec(html)[1], part = /assets\/airfield-[^"]+\.js/.exec(html)[0];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
for (const [what, times] of [[main, 1], [main, 2], [part, 1], [css, 1], ['world/land.bin', 1]]) {
  let left = times; const s = createServer((q, r) => { const f = q.url.slice(1).split('?')[0] || 'index.html', gone = f === what && left-- > 0;
    r.setHeader('cache-control', f === 'index.html' ? 'no-cache' : 'public, max-age=31536000, immutable'); if (gone || (f !== 'index.html' && !existsSync(`dist/${f}`))) { r.statusCode = 404; r.end(); return; }
    r.setHeader('content-type', KIND[f.split('.').pop()] ?? 'application/octet-stream'); r.end(f === 'index.html' ? html : readFileSync(`dist/${f}`)); });
  await new Promise((go) => { s.listen(5377, go); }); const c = await b.newContext(), p = await c.newPage(), t = Date.now(); await p.goto('http://localhost:5377/').catch(() => {});
  const ok = await p.waitForSelector('.shift', { timeout: 18000 }).then(() => true, () => false), dressed = await p.evaluate("getComputedStyle(document.querySelector('.shift') ?? document.body).fontFamily");
  console.log(ok ? 'ok     ' : 'STUCK  ', `${what} missing ${times}x`, Date.now() - t, 'ms', dressed.slice(0, 30)); await c.close(); s.closeAllConnections(); await new Promise((go) => { s.close(go); });
}
await b.close();
