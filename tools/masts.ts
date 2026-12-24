// Where light masts can stand on San Francisco's ramps, clear of every wing: AIRPORT=ksfo node --experimental-strip-types tools/masts.ts
import { clearOfWings, paved } from '../src/render/clear.ts';
import { SHAPES, TERMINALS } from '../src/render/site.ts';
const within = (x: number, z: number, p: readonly (readonly [number, number])[]) => { let on = false; p.forEach(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on; }); return on; };
const bridges = SHAPES.filter((s) => s.kind === 'bridge').flatMap((s) => s.p);
const out: number[][] = [];
for (let x = 430; x < 1712; x += 6) for (let z = 420; z < 1760; z += 6) {
  if (!paved(x, z) || !clearOfWings(x, z, 6) || TERMINALS.some((t) => within(x, z, t.p) || t.p.some(([a, b]) => Math.hypot(a - x, b - z) < 7))) continue;
  if (bridges.some(([a, b]) => Math.hypot(a - x, b - z) < 9) || out.some(([a, b]) => Math.hypot(a! - x, b! - z) < 125)) continue;
  out.push([x, z]);
}
console.log(out.length, JSON.stringify(out));
