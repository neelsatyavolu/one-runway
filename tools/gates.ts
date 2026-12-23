// Any two gates whose planes would touch when both are parked. node --experimental-strip-types tools/gates.ts
import { TYPES } from '../src/sim/aircraft.ts';
import { touching } from '../src/sim/contact.ts';
import { STANDS } from '../src/sim/network.ts';
import type { Plane } from '../src/sim/plane.ts';
import { AIRLINES } from '../src/sim/traffic.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
import { World } from '../src/sim/world.ts';
const w = new World({ ...SCENARIOS[1]!, parked: 0 }), all = Object.values(STANDS), who = (area: string) => AIRLINES.filter((a) => a.area === area).flatMap((a) => a.types.map(([t]) => t));
const at = (s: (typeof all)[number], type: string): Plane => { const p = w.newPlane(s.id, 'SWA', type, false, s.id, 0); w.addAtGate(p); w.planes.length = 0; return p; };
const bad = new Set<string>(); for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { if (Math.hypot(a.stop[0] - b.stop[0], a.stop[1] - b.stop[1]) > 90) continue;
  for (const t of new Set(who(a.area))) for (const u of new Set(who(b.area))) if (TYPES[t]!.span <= a.span + 0.5 && TYPES[u]!.span <= b.span + 0.5 && touching(at(a, t), at(b, u))) bad.add(`${a.id} ${t} (${a.span}) touches ${b.id} ${u} (${b.span})`); }
for (const x of bad) console.log(x); console.log(bad.size, 'pairs touch');
