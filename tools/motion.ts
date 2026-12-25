// AIRPORT=ksan|ksfo|katl node --experimental-strip-types tools/motion.ts [minutes] [seed]
// How evenly every plane on the ground and in the air moves, step by step: places it jumps, turns that snap, speed that kicks.
import { Autopilot } from '../src/sim/autopilot.ts';
import { wrap } from '../src/sim/geom.ts';
import { OPEN, openShift } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

const [minutes = 60, seed = 3] = process.argv.slice(2).map(Number);
const world = new World({ ...openShift({ ...OPEN }), minutes, curfew: null, seed, lives: Infinity }, seed), pilot = new Autopilot(world);
interface Was { x: number; z: number; alt: number; h: number; v: number; pitch: number; roll: number; steer: number; phase: string; dh: number; a: number; dp: number; dr: number }
const was = new Map<string, Was>();
/** Per kind of fault and phase: how often, and the worst with where it was. */
const found = new Map<string, { n: number; worst: number; at: string }>(), lots = new Map<string, number[]>();
const note = (kind: string, much: number, limit: number, at: string) => {
  const all = lots.get(kind) ?? []; all.push(much); lots.set(kind, all);
  if (much <= limit) return; const f = found.get(kind) ?? { n: 0, worst: 0, at: '' }; f.n++; if (much > f.worst) { f.worst = much; f.at = at; } found.set(kind, f);
};
while (!world.over) {
  world.step(); pilot.step();
  const seen = new Set<string>();
  for (const p of world.planes) {
    seen.add(p.id); const w = was.get(p.id), at = `${p.id} ${p.type.id} ${w?.phase}>${p.phase} gate ${p.stand} ${p.x | 0},${p.z | 0} v ${p.v.toFixed(1)} t ${world.time.toFixed(1)}`;
    const now: Was = { x: p.x, z: p.z, alt: p.alt, h: p.h, v: p.v, pitch: p.pitch, roll: p.roll, steer: p.steer, phase: p.phase, dh: 0, a: 0, dp: 0, dr: 0 };
    if (w) {
      now.dh = wrap(p.h - w.h) / STEP; now.a = (p.v - w.v) / STEP; now.dp = (p.pitch - w.pitch) / STEP; now.dr = (p.roll - w.roll) / STEP;
      const go = Math.hypot(p.x - w.x, p.z - w.z, p.alt - w.alt), k = p.phase;
      note(`jump    ${k}`, Math.abs(go - (p.v + w.v) / 2 * STEP), 0.06, at);
      note(`snap    ${k}`, Math.abs(now.dh - w.dh) * 57.3, 0.6, at); // degrees a second, gained in one step
      note(`kick    ${k}`, Math.abs(now.a - w.a), 0.12, at); // m/s2 gained in one step
      note(`nod     ${k}`, Math.abs(now.dp - w.dp) * 57.3, 0.6, at);
      note(`bank    ${k}`, Math.abs(now.dr - w.dr) * 57.3, 0.8, at);
      note(`wheel   ${k}`, Math.abs(p.steer - w.steer) * 57.3 / STEP, 40, at);
    }
    was.set(p.id, now);
  }
  for (const id of was.keys()) if (!seen.has(id)) was.delete(id);
}
const s = world.stats; console.log(`${minutes} min, landed ${s.landed}, departed ${s.departed}, step ${STEP}`);
for (const [k, f] of [...found].sort()) { const all = lots.get(k)!.sort((a, b) => a - b); console.log(`${k.padEnd(20)} ${String(f.n).padStart(6)} of ${String(all.length).padStart(7)}  worst ${f.worst.toFixed(2).padStart(7)}  99.9% ${all[Math.floor(all.length * 0.999)]!.toFixed(2)}  ${f.at}`); }
