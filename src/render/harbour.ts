// The boats in the harbour and the piers they lie at.
import { coarse } from './coarse.ts';
import { type BufferGeometry, Euler, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { within } from './plaza.ts';
import { motorboat, sailboat } from './boats.ts';
import { Scatter } from './scatter.ts';
import { patch } from './shared.ts';
import { Builder, outset, type RGB } from './solids.ts';

const WHITE: RGB = [0.72, 0.72, 0.7], DARK: RGB = [0.03, 0.035, 0.04];

function hull(b: Builder, sail: boolean, side: RGB): BufferGeometry {
  b.prism([[5.5, 0], [2.5, 1.7], [-5, 1.6], [-5, -1.6], [2.5, -1.7]], -0.2, 1.1, side, [0.45, 0.36, 0.24]);
  if (sail) { b.box(-0.5, 1.1, 0, 3.6, 0.7, 1.6, WHITE); b.tube(0.6, 1.1, 0, 0.09, 15, [0.6, 0.6, 0.6], 0.06, 5); b.box(-1.9, 2.4, 0, 4.6, 0.35, 0.35, [0.05, 0.12, 0.3]); }
  else { b.box(-0.8, 1.1, 0, 5, 1.3, 2.6, WHITE); b.box(-0.6, 1.6, 0, 5.05, 0.5, 2.65, DARK); b.box(-1.2, 2.4, 0, 3, 0.9, 2.2, WHITE); }
  return b.build();
}
/** Land, or within a few metres of a building. */
export function dryGround(height: (x: number, z: number) => number, buildings: readonly { p: readonly number[] }[]): (x: number, z: number) => boolean {
  const near = buildings.map(({ p }) => { const o: [number, number][] = []; for (let k = 0; k < p.length; k += 2) o.push([p[k]!, p[k + 1]!]); const xs = o.map((v) => v[0]), zs = o.map((v) => v[1]); return { o, x0: Math.min(...xs) - 3, x1: Math.max(...xs) + 3, z0: Math.min(...zs) - 3, z1: Math.max(...zs) + 3 }; });
  const cells = new Map<string, typeof near>(), W = 60; // by tile, as there are thousands of buildings
  for (const b of near) for (let i = Math.floor(b.x0 / W); i <= Math.floor(b.x1 / W); i++) for (let j = Math.floor(b.z0 / W); j <= Math.floor(b.z1 / W); j++) { const k = `${i},${j}`, c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]); }
  return (x, z) => height(x, z) > -4.2 || (cells.get(`${Math.floor(x / W)},${Math.floor(z / W)}`) ?? []).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && within(outset(b.o, 3), x, z));
}
/** Boats moored along the piers of the map, piers under them. `dry`: land or a building, where no boat can lie. */
export function harbour(piers: readonly (readonly number[])[], share: number, dry: (x: number, z: number) => boolean): { piers: Mesh; boats: Scatter[] } {
  const deck = new Builder(), spots: [number, number, number][] = [], SEA = -4.6;
  for (const p of piers) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!, az = p[i + 1]!, bx = p[i + 2]!, bz = p[i + 3]!, L = Math.hypot(bx - ax, bz - az), h = Math.atan2(bz - az, bx - ax); if (L < 2) continue;
    deck.box((ax + bx) / 2, SEA + 0.6, (az + bz) / 2, L, 0.4, 2.4, [0.42, 0.4, 0.36], h);
    if (Math.abs(ax) < 9000) for (let d = 5; d < L - 3; d += 5.4) for (const s of [-1, 1]) if (((d * 7.3 + ax) % 1 + 1) % 1 < 0.8 * share) spots.push([ax + Math.cos(h) * d - Math.sin(h) * s * 7.6, az + Math.sin(h) * d + Math.cos(h) * s * 7.6, h + s * Math.PI / 2]);
  }
  // no boat lies over a quay, another pier or its neighbour
  const planks: [number, number][] = piers.flatMap((p) => { const out: [number, number][] = []; for (let i = 0; i + 3 < p.length; i += 2) { const L = Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!); for (let d = 0; d <= L; d += 2) out.push([p[i]! + ((p[i + 2]! - p[i]!) * d) / (L || 1), p[i + 1]! + ((p[i + 3]! - p[i + 1]!) * d) / (L || 1)]); } return out; });
  const taken = new Map<string, [number, number][]>(), cell = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`, close = (x: number, z: number, gap: number) => { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [u, v] of taken.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(u - x, v - z) < gap) return true; return false; };
  const put = (x: number, z: number) => { const k = cell(x, z), c = taken.get(k); if (c) c.push([x, z]); else taken.set(k, [[x, z]]); };
  for (const [x, z] of planks) put(x, z);
  const free = spots.filter(([x, z, h]) => { const along = [-4.5, 0, 4.5].map((d) => [x + Math.cos(h) * d, z + Math.sin(h) * d] as const); if (along.some(([u, v]) => dry(u, v)) || along.slice(1).some(([u, v]) => close(u, v, 3.4)) || close(x, z, 4.2)) return false; put(x, z); put(...(along[2] as [number, number])); return true; });
  const m = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), { key: 'plain-colour' }), q = new Quaternion(), M = new Matrix4();
  const kinds: [boolean, RGB][] = [[true, WHITE], [false, WHITE], [true, [0.03, 0.05, 0.12]], [false, [0.5, 0.47, 0.4]], [true, [0.2, 0.03, 0.03]], [true, [0.45, 0.5, 0.52]]], pick = [0, 1, 0, 1, 2, 0, 3, 1, 0, 5, 1, 4, 0, 2, 1];
  const boats = kinds.map(([sail, side], k) => { const mine = free.filter((_, i) => pick[(i * 7 + (i >> 4)) % pick.length] === k), matrices = new Float32Array(mine.length * 16);
    mine.forEach(([x, z, h], i) => { const s = 0.8 + ((i * 0.37 + k) % 1) * 0.6; M.compose(new Vector3(x, SEA, z), q.setFromEuler(new Euler(0, -h, 0)), new Vector3(s, s, s)).toArray(matrices, i * 16); });
    return new Scatter({ levels: [{ shape: sail ? sailboat(side) : motorboat(side), from: 110 }, { shape: hull(new Builder(), sail, side), from: 14 }, { shape: coarse(hull(new Builder(), sail, side), 1.1), from: 0 }], material: m, matrices, colours: new Float32Array(mine.length * 3).fill(1), tall: 16, shadow: false }); });
  return { piers: new Mesh(deck.build(), m), boats };
}
