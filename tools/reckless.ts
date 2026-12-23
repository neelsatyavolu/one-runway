// A player who gives random orders: finds errors, and what crashes come of it. node --experimental-strip-types tools/reckless.ts [seeds] [minutes] [orders per minute]
import { commandsFor, give } from '../src/commands/commands.ts';
import { Game } from '../src/game.ts';
import { SCENARIOS } from '../src/sim/scenario.ts';
const seeds = Number(process.argv[2] ?? 30), minutes = Number(process.argv[3] ?? 20), rate = Number(process.argv[4] ?? 12); let crashes = 0, broke = 0, shifts = 0; const kinds = new Map<string, number>();
for (const s of SCENARIOS) for (let k = 1; k <= seeds; k++) {
  const g = new Game({ ...s, minutes, lives: Infinity }, false, k * 31), w = g.world; let r = k * 7919 + s.id.length; const next = () => ((r = (r * 48271) % 2147483647) / 2147483647), log: string[] = []; shifts++;
  try {
    while (!w.over && w.time < minutes * 60) {
      w.step(); if (next() > rate / 60 / 20) continue;
      const all = w.planes.flatMap((p) => commandsFor(w, p).map((c) => ({ p, c }))); if (!all.length) continue;
      const { p, c } = all[Math.floor(next() * all.length)]!; let arg: string | undefined;
      if (c.id === 'taxi') { const list = w.taxiChoices(p); arg = list[Math.floor(next() * list.length)]?.id; } else if (c.id === 'exit') { const list = w.exits(p, 2.4).slice(0, 7); arg = list[Math.floor(next() * list.length)]?.id; }
      const a = give(w, p, c.id, arg as never); log.push(`${w.time | 0} ${p.id} ${p.phase} ${c.id} ${arg ?? ''} ${a.ok}`);
    }
  } catch (e) { broke++; console.log('BROKE', s.id, k * 31, `t=${w.time | 0}`, (e as Error).message, '|', log.slice(-3).join(' ; ')); continue; }
  if (w.crash) { crashes++; const [a, b] = w.crash.planes.map((id) => w.plane(id)!), kind = [a!.phase, b!.phase].sort().join('+'); kinds.set(kind, (kinds.get(kind) ?? 0) + 1); if ((kinds.get(kind) ?? 0) <= 3) console.log(kind, s.id, k * 31, `t=${w.time | 0}`, [a!, b!].map((p) => `${p.id} ${p.type.icao} ${p.x | 0},${p.z | 0} alt${p.alt | 0} v${p.v | 0} to${p.takeoff} clr${p.cleared}`).join(' / '), '|', log.filter((l) => l.includes(a!.id) || l.includes(b!.id)).slice(-5).join(' ; ')); }
}
console.log(shifts, 'shifts', crashes, 'crashes', broke, 'broke', JSON.stringify([...kinds]));
