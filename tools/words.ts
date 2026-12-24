// Lines on the radio that have a word nobody recorded: AIRPORT=ksfo node --experimental-strip-types tools/words.ts
import { bank, pieces } from '../src/audio/phrases.ts'; import { Autopilot } from '../src/sim/autopilot.ts'; import { SCENARIOS } from '../src/sim/scenario.ts'; import { World } from '../src/sim/world.ts';
const bad = new Set<string>(); let n = 0;
for (const s of SCENARIOS) for (const seed of [1, 2]) { const w = new World(s, seed), a = new Autopilot(w); for (let i = 0; i < 1500 * 20; i++) { a.step(); w.step(); if (w.over) break; } for (const l of w.radio) { n++; const p = pieces(l.text, l.from, l.plane); if (!p || p.some((q) => !q.flight && !bank(l.from).has(q.key))) bad.add(l.text.replace(/^[A-Z]{3}\d+/, '…')); } }
console.log(n, 'lines', bad.size, 'bad', [...bad].slice(0, 25));
