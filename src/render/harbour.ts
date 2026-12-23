// The boats in the harbour and the piers they lie at.
import { type BufferGeometry, Euler, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

const WHITE: RGB = [0.72, 0.72, 0.7], DARK: RGB = [0.03, 0.035, 0.04];

function hull(b: Builder, sail: boolean): BufferGeometry {
  b.prism([[5.5, 0], [2.5, 1.7], [-5, 1.6], [-5, -1.6], [2.5, -1.7]], -0.2, 1.1, WHITE, [0.45, 0.36, 0.24]);
  if (sail) { b.box(-0.5, 1.1, 0, 3.6, 0.7, 1.6, WHITE); b.tube(0.6, 1.1, 0, 0.09, 15, [0.6, 0.6, 0.6], 0.06, 5); b.box(-1.9, 2.4, 0, 4.6, 0.35, 0.35, [0.05, 0.12, 0.3]); }
  else { b.box(-0.8, 1.1, 0, 5, 1.3, 2.6, WHITE); b.box(-0.6, 1.6, 0, 5.05, 0.5, 2.65, DARK); b.box(-1.2, 2.4, 0, 3, 0.9, 2.2, WHITE); }
  return b.build();
}
/** Boats moored along the piers of the map, piers under them. */
export function harbour(piers: readonly (readonly number[])[], share: number): (Mesh | InstancedMesh)[] {
  const deck = new Builder(), spots: [number, number, number][] = [], SEA = -4.6;
  for (const p of piers) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!, az = p[i + 1]!, bx = p[i + 2]!, bz = p[i + 3]!, L = Math.hypot(bx - ax, bz - az), h = Math.atan2(bz - az, bx - ax); if (L < 2) continue;
    deck.box((ax + bx) / 2, SEA + 0.6, (az + bz) / 2, L, 0.4, 2.4, [0.42, 0.4, 0.36], h);
    if (Math.abs(ax) < 9000) for (let d = 5; d < L - 3; d += 5.4) for (const s of [-1, 1]) if (((d * 7.3 + ax) % 1 + 1) % 1 < 0.8 * share) spots.push([ax + Math.cos(h) * d - Math.sin(h) * s * 7.6, az + Math.sin(h) * d + Math.cos(h) * s * 7.6, h + s * Math.PI / 2]);
  }
  const m = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), { key: 'plain-colour' }), q = new Quaternion(), M = new Matrix4();
  const boats = [true, false].map((sail, k) => { const mine = spots.filter((_, i) => (i * 7) % 5 < 3 === sail), b = new InstancedMesh(hull(new Builder(), sail), m, mine.length);
    mine.forEach(([x, z, h], i) => { const s = 0.8 + ((i * 0.37 + k) % 1) * 0.6; b.setMatrixAt(i, M.compose(new Vector3(x, SEA, z), q.setFromEuler(new Euler(0, -h, 0)), new Vector3(s, s, s))); }); b.computeBoundingSphere(); return b; });
  return [new Mesh(deck.build(), m), ...boats];
}
