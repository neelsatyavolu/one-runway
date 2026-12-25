// An airport's buildings again for further off, from the packed ones: corners closer than a pixel there become one, and small tiles are drawn
// together. Writes public/world-*/buildings.far.bin: AIRPORT=ksfo node --experimental-strip-types tools/flightline/far.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry } from 'three';
import { coarse } from '../../src/render/coarse.ts';
import { type StructureTile, unpackStructures } from '../../src/render/structuresFile.ts';
import { packStructures } from './packing.ts';
const CELL = Number(process.argv[2] ?? 2), STEP = 16, WORLD = process.env.AIRPORT === 'katl' ? 'world-atl' : 'world-sfo', OUT = `public/${WORLD}/buildings.far.bin`;
const all = unpackStructures(new Uint8Array(gunzipSync(readFileSync(`public/${WORLD}/buildings.bin`))).buffer); let was = 0, now = 0;
const tiles = all.map((t): StructureTile => {
  const n = t.position.length / 4, at = new Float32Array(n * 3), what = new Float32Array(n), normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { at[i * 3 + k] = t.position[i * 4 + k]! * t.step; normal[i * 3 + k] = t.normal[i * 4 + k]! / 127; } what[i] = t.position[i * 4 + 3]!; }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('what', new BufferAttribute(what, 1)); if (t.uv) g.setAttribute('uv', new BufferAttribute(Float32Array.from(t.uv), 2)); g.setIndex(new BufferAttribute(t.index, 1));
  const c = coarse(g, CELL), ix = c.index!.array, p = c.getAttribute('position'), m = p.count, position = new Int16Array(m * 4), dir = new Int8Array(m * 4), uv = t.uv ? Int16Array.from(c.getAttribute('uv').array) : null; was += t.index.length / 3; now += ix.length / 3;
  for (let i = 0; i < m; i++) { for (let k = 0; k < 3; k++) { position[i * 4 + k] = Math.round(p.getComponent(i, k) * STEP); dir[i * 4 + k] = Math.round(c.getAttribute('normal').getComponent(i, k) * 127); } position[i * 4 + 3] = c.getAttribute('what').getX(i); }
  return { ...t, step: 1 / STEP, runs: [ix.length, 0, 0, 0], position, normal: dir, uv, index: Uint32Array.from(ix) };
});
const plain = packStructures(tiles, STEP), zipped = gzipSync(plain, { level: 9 }); writeFileSync(OUT, zipped);
console.log(tiles.length, 'tiles,', was, 'triangles become', now, '; zipped', Math.round(zipped.length / 1e3), 'KB');
