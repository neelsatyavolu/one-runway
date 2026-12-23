// The fixed viewpoints every change is judged from. node tools/views.mjs <folder> [shift] [names...]
import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const S = Math.PI / 2, V = {
  tower: 'tower', t1: 't1', t2: 't2', runway: 'runway', map: 'overhead',
  gate: { x: 1130, y: 4, z: 262, far: 62, yaw: S + 0.5, tilt: 0.12, fov: 45 }, ramp: { x: 1290, y: 3, z: 205, far: 90, yaw: 0.25, tilt: 0.1, fov: 45 },
  taxiway: { x: 1345, y: 1, z: 80, far: 70, yaw: S - 0.6, tilt: 0.35, fov: 45 }, t2w: { x: 60, y: 4, z: 400, far: 170, yaw: S - 0.5, tilt: 0.3, fov: 45 },
  curb: { x: 1240, y: 4, z: 385, far: 190, yaw: -S + 0.3, tilt: 0.3, fov: 45 }, city: { x: 2500, y: 5, z: 250, far: 700, yaw: 0.35, tilt: 0.16, fov: 45 }, touchdown: { x: 1950, y: 0, z: 0, far: 60, yaw: 0.2, tilt: 0.3, fov: 45 },
};
const [, , dir = 'shots/v', shift = 'bay-breeze', ...only] = process.argv; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const names = only.length ? only : Object.keys(V), halves = [names.filter((_, i) => i % 2 === 0), names.filter((_, i) => i % 2)];
await Promise.all(halves.filter((h) => h.length).map(async (list) => {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('error', m.text().slice(0, 600)); });
  await p.goto(`http://localhost:5199/?shift=${shift}&test&quality=high`); await p.waitForFunction('window.one?.view?.renderer && window.one.game', null, { timeout: 40000 });
  await p.evaluate(`one.skip(${process.env.AT ?? 200})`); if (!process.env.HUD) await p.addStyleTag({ content: '#hud,#labels{display:none}' }); await p.waitForTimeout(3000);
  for (const n of list) { const v = V[n]; await p.evaluate(typeof v === 'string' ? `one.view.setCamera('${v}')` : `one.view.cameras.recall(${JSON.stringify(v)})`); await p.waitForTimeout(1900); await p.screenshot({ path: `${dir}/${n}.png` }); }
}));
await b.close();
