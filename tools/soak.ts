// node --experimental-strip-types tools/soak.ts [first seed] [shifts] [minutes] [light|steady|rush: open shifts only]; HEAVY=0.4 for that share of wide jets
// Plays whole shifts with the plain controller and reports anything that should never happen.
import { Autopilot } from '../src/sim/autopilot.ts';
import { OPEN, type OpenShift, SCENARIOS, openShift } from '../src/sim/scenario.ts';
import { STEP, World } from '../src/sim/world.ts';

const [first = 1, shifts = 6, minutes = 60] = process.argv.slice(2, 5).map(Number), open = process.argv[5] as OpenShift['traffic'] | undefined;
let bad = 0;
/** In a line that ends at the hold line: waiting its turn, not stuck. */
function queued(world: World, id: string): boolean {
  let p = world.plane(id);
  for (let i = 0; p && i < 20; i++) { if (['holding', 'entering', 'lined', 'roll'].includes(p.phase)) return true; if (p.phase === 'taxiOut' && !p.blockedBy) return true; p = p.blockedBy ? world.plane(p.blockedBy) : undefined; }
  return false;
}
for (let seed = first; seed < first + shifts; seed++) {
  const base = open ? openShift({ ...OPEN, traffic: open }) : SCENARIOS[seed % SCENARIOS.length]!;
  const world = new World({ ...base, ...(process.env.HEAVY ? { heavies: Number(process.env.HEAVY) } : {}), minutes, curfew: null, seed, lives: Infinity }, seed), pilot = new Autopilot(world);
  const t0 = performance.now();
  const trouble: string[] = [];
  const stuck = new Map<string, { s: number; at: number }>();
  try {
    while (!world.over) {
      world.step(); pilot.step();
      if (Math.round(world.time / STEP) % 200) continue;
      for (const p of world.planes) {
        if (![p.x, p.z, p.alt, p.h, p.v, p.pitch, p.roll, p.power].every(Number.isFinite)) throw new Error(`${p.id} has a bad number in ${p.phase}`);
        if (world.onRunway(p) && p.phase === 'taxiOut') trouble.push(`${p.id} on the runway without clearance`);
        const moving = ['taxiIn', 'taxiOut', 'push', 'rollout', 'crossing'].includes(p.phase) && p.drive;
        const was = stuck.get(p.id);
        if (!moving) { stuck.delete(p.id); continue; }
        if (!was || Math.abs(was.s - p.drive!.s) > 1) stuck.set(p.id, { s: p.drive!.s, at: world.time });
        else if (world.time - was.at > 420 && !queued(world, p.id)) { trouble.push(`${p.id} (${p.type.id}, gate ${p.stand}) stuck ${p.phase} at ${p.x | 0},${p.z | 0} by ${p.blockedBy} t=${world.time | 0}`); was.at = world.time; }
      }
    }
  } catch (e) { trouble.push(`stopped: ${(e as Error).stack?.split('\n').slice(0, 4).join(' ')}`); }
  if (world.over === 'crash') trouble.push(`crash ${world.crash!.planes} at ${world.crash!.x | 0},${world.crash!.z | 0}`);
  const s = world.stats;
  bad += trouble.length ? 1 : 0;
  console.log(`${seed} ${base.id.padEnd(12)} ${(world.time / 60).toFixed(0)} min, landed ${s.landed}, departed ${s.departed}, around ${s.goarounds}, conflicts ${s.conflicts}, score ${world.score}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  for (const t of [...new Set(trouble)].slice(0, 5)) console.log('   !', t);
  if (process.env.WHY) for (const e of world.events.filter((v) => v.points < 0)) console.log('   -', Math.round(e.at), e.text);
}
console.log(bad ? `${bad} of ${shifts} shifts had trouble` : `all ${shifts} shifts clean`);
process.exit(bad ? 1 : 0);
