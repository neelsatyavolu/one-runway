// Squeezes what structures.py wrote into public/world-*/buildings.bin, and its parts too thin to see at first into buildings.fine.bin: AIRPORT=ksfo node --experimental-strip-types tools/flightline/pack.mjs <folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { packStructures, part } from './packing.ts';
await MeshoptEncoder.ready; const WORLD = process.env.AIRPORT === 'katl' ? 'world-atl' : 'world-sfo';
const dir = process.argv[2], index = JSON.parse(readFileSync(`${dir}/index.json`)), raw = readFileSync(`${dir}/raw.bin`);
const tiles = index.tiles.map((t) => {
  const n = t.corners, corners = t.runs.reduce((a, b) => a + b, 0), take = (from, size) => new Uint8Array(raw.buffer.slice(raw.byteOffset + from, raw.byteOffset + from + size));
  const pos = take(t.at, n * 8), normal = take(t.at + n * 8, n * 4), uv = take(t.at + n * 12, n * 4), ix = new Uint32Array(take(t.at + n * 16, corners * 4).buffer);
  // each run's triangles in an order the card likes, then the corners in the order they are first used
  let from = 0; for (const r of t.runs) { const run = ix.slice(from, from + r); if (r) { const [table] = MeshoptEncoder.reorderMesh(run, true, true), back = new Uint32Array(r); table.forEach((to, was) => { if (to !== 0xffffffff) back[to] = was; }); ix.set(run.map((v) => back[v]), from); } from += r; }
  const order = new Int32Array(n).fill(-1); let next = 0; for (const v of ix) if (order[v] < 0) order[v] = next++;
  const moved = (src, size) => { const out = new Uint8Array(next * size); for (let i = 0; i < n; i++) if (order[i] >= 0) out.set(src.subarray(i * size, (i + 1) * size), order[i] * size); return out; };
  const p = moved(pos, 8), o = moved(normal, 4), u = moved(uv, 4);
  return { x: t.x, z: t.z, step: index.step, group: t.group, tower: t.tower, runs: t.runs, low: t.low, high: t.high, position: new Int16Array(p.buffer), normal: new Int8Array(o.buffer), uv: t.group ? new Int16Array(u.buffer) : null, index: ix.map((v) => order[v]) };
});
for (const [name, thin] of [['buildings', false], ['buildings.fine', true]]) {
  const plain = packStructures(tiles.map((t) => part(t, thin)), index.step), out = gzipSync(plain, { level: 9 });
  writeFileSync(`public/${WORLD}/${name}.bin`, out); console.log(name, (plain.length / 1e6).toFixed(2), 'MB, zipped', (out.length / 1e6).toFixed(2));
}
