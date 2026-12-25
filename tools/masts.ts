// Leaves out of data/ksfo/masts.json (written by tools/flightline/structures.py) any light mast that a wing of ours would touch, and
// gives those the survey did not measure a usual height: AIRPORT=ksfo node --experimental-strip-types tools/masts.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { clearOfWings, paved } from '../src/render/clear.ts';
const FILE = `data/${process.env.AIRPORT}/masts.json`, all = JSON.parse(readFileSync(FILE, 'utf8')) as [number, number, number][];
const kept = all.filter(([x, , z]) => clearOfWings(x, z, 3)).map(([x, h, z]) => [x, h > 12 ? h : paved(x, z) ? 26 : 10, z]);
writeFileSync(FILE, JSON.stringify(kept)); console.log(kept.length, 'masts of', all.length, 'on the paving', kept.filter(([x, , z]) => paved(x!, z!)).length);
