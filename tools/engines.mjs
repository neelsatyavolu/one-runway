// The same shift in Safari's and Firefox's engines: errors, frame rate, and a picture of a plane close by. node tools/engines.mjs <folder>
import { firefox, webkit } from 'playwright';
await Promise.all(Object.entries({ webkit, firefox }).map(async ([name, kind]) => {
  let b; try { b = await kind.launch({ headless: true }); } catch (e) { console.log(name, 'is not installed:', e.message.split('\n')[0]); return; }
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') bad.push(m.text().slice(0, 200)); });
  await p.goto(`http://localhost:${process.env.PORT ?? 5199}/?test&shift=bay-breeze&quality=high`); await p.waitForFunction('window.one?.game', null, { timeout: 60000 }); await p.evaluate('one.skip(120)');
  await p.evaluate("(()=>{const id=one.game.world.planes.find(q=>q.phase==='gate'&&q.type.id==='b738')?.id;one.view.setCamera('follow',id)})()"); await p.waitForTimeout(500); await p.evaluate('one.view.cameras.goal={...one.view.cameras.goal,far:50}'); await p.waitForTimeout(9000);
  const fps = await p.evaluate(() => new Promise((k) => { let n = 0; const s = performance.now(), f = () => { n++; if (performance.now() - s > 4000) k((n / 4).toFixed(0)); else requestAnimationFrame(f); }; f(); }));
  await p.screenshot({ path: `${process.argv[2]}/${name}.png` }); console.log(name, fps, 'fps', bad.length ? [...new Set(bad)].slice(0, 6) : 'no errors'); await b.close();
}));
