// Squeezes what structures.py wrote into public/world-sfo/buildings.bin: node tools/flightline/pack.mjs <folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const dir = process.argv[2], index = JSON.parse(readFileSync(`${dir}/index.json`)), raw = readFileSync(`${dir}/raw.bin`), parts = []; let at = 0;
const add = (b) => { parts.push(b); const pad = (4 - (b.length % 4)) % 4; if (pad) parts.push(new Uint8Array(pad)); const from = at; at += b.length + pad; return [from, b.length]; };
const tiles = index.tiles.map((t) => {
  const n = t.corners, corners = t.runs.reduce((a, b) => a + b, 0), take = (from, size) => new Uint8Array(raw.buffer.slice(raw.byteOffset + from, raw.byteOffset + from + size));
  const pos = take(t.at, n * 8), normal = take(t.at + n * 8, n * 4), uv = take(t.at + n * 12, n * 4), ix = new Uint32Array(take(t.at + n * 16, corners * 4).buffer);
  // each run's triangles in an order the card likes, then the corners in the order they are first used
let from = 0; for (const r of t.runs) { const run = ix.slice(from, from + r); if (r) { const [table] = MeshoptEncoder.reorderMesh(run, true, true), back = new Uint32Array(r); table.forEach((to, was) => { if (to !== 0xffffffff) back[to] = was; }); ix.set(run.map((v) => back[v]), from); } from += r; }
  const order = new Int32Array(n).fill(-1); let next = 0; for (const v of ix) if (order[v] < 0) order[v] = next++;
  const moved = (src, size) => { const out = new Uint8Array(next * size); for (let i = 0; i < n; i++) if (order[i] >= 0) out.set(src.subarray(i * size, (i + 1) * size), order[i] * size); return out; };
  const re = ix.map((v) => order[v]), wide = next > 65535 ? 4 : 2;
  const streams = { pos: add(MeshoptEncoder.encodeGltfBuffer(moved(pos, 8), next, 8, 'ATTRIBUTES')), normal: add(MeshoptEncoder.encodeGltfBuffer(moved(normal, 4), next, 4, 'ATTRIBUTES')), index: add(MeshoptEncoder.encodeGltfBuffer(wide === 4 ? new Uint8Array(re.buffer) : new Uint8Array(new Uint16Array(re).buffer), corners, wide, 'TRIANGLES')), ...(t.group ? { uv: add(MeshoptEncoder.encodeGltfBuffer(moved(uv, 4), next, 4, 'ATTRIBUTES')) } : {}) };
  return { x: t.x, z: t.z, group: t.group, tower: t.tower, corners: next, runs: t.runs, low: t.low, high: t.high, wide, ...streams };
});
let head = Buffer.from(JSON.stringify({ step: index.step, tiles })); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
const size = Buffer.alloc(4); size.writeUInt32LE(head.length); const out = gzipSync(Buffer.concat([size, head, ...parts]), { level: 9 });
writeFileSync('public/world-sfo/buildings.bin', out); console.log('packed', (at / 1e6).toFixed(2), 'MB, zipped', (out.length / 1e6).toFixed(2));
