// AIRPORT=ksfo node --experimental-strip-types tools/gear.ts [shifts] [minutes]: plays shifts and reports wherever a wheel leaves the pavement.
import { Autopilot } from '../src/sim/autopilot.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';
import { paved } from '../src/render/clear.ts';
import { onLine, LINES } from '../src/sim/network.ts';

const [shifts = SCENARIOS.length, minutes = 40] = process.argv.slice(2, 4).map(Number);
const runway = (x: number, z: number) => LINES.some((l) => { const [s, t] = onLine(l, x, z); return s > -60 && s < l.length + 60 && Math.abs(t) < l.width / 2; });
const spots = new Map<string, { n: number; planes: Set<string>; phases: Set<string> }>();
for (let seed = 1; seed <= shifts; seed++) {
  const w = new World({ ...SCENARIOS[seed % SCENARIOS.length]!, minutes, curfew: null, seed, lives: Infinity }, seed), pilot = new Autopilot(w);
  while (!w.over) {
    w.step(); pilot.step(); if (Math.round(w.time / STEP) % 30) continue;
    for (const p of w.planes) {
      if (p.alt > 0.5) continue;
      const c = Math.cos(p.h), n = Math.sin(p.h), half = p.type.span > 45 ? 5.5 : 3.8, x = p.x - c * p.type.wheelbase, z = p.z - n * p.type.wheelbase;
      if ([[p.x, p.z], [x - n * half, z + c * half], [x + n * half, z - c * half]].every(([a, b]) => paved(a!, b!) || runway(a!, b!))) continue;
      const key = `${Math.round(x / 40) * 40},${Math.round(z / 40) * 40}`, s = spots.get(key) ?? { n: 0, planes: new Set(), phases: new Set() }; s.n++; s.planes.add(`${p.type.id}/${p.exit ?? ''}/${p.stand}`); s.phases.add(p.phase); spots.set(key, s);
    }
  }
}
for (const [k, s] of [...spots].sort((a, b) => b[1].n - a[1].n)) console.log(k.padEnd(12), String(s.n).padStart(5), [...s.phases].join('+'), [...s.planes].slice(0, 4).join(' '));
console.log(spots.size ? `${spots.size} places off the pavement` : 'every wheel stays on the pavement');
process.exit(spots.size ? 1 : 0);
