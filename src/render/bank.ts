// The bay's edge at San Francisco: broken rock heaped from the field down into the water.
import { type BufferGeometry, Color, IcosahedronGeometry, MeshStandardMaterial, Object3D } from 'three';
import { Scatter } from './scatter.ts';
import { patch } from './shared.ts';
import { Builder } from './solids.ts';

const EACH = 0.9, WATER = -4.6; // boulders to a metre of bank
/** A rock with its faces left on: `detail` 1 for near by, 0 for far off. */
function rock(detail: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, detail), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.3 * Math.sin(x * 4.7 + 1) * Math.sin(z * 4.1 + y * 3.3); p.setXYZ(i, x * k * 1.15, y * k * 0.75, z * k * 0.9); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return new Builder().add(g, [0.2, 0.185, 0.158]).build();
}
/** `banks`: the foot of each stretch, water on the right of the way it runs: x, z and the bank's width, three numbers a point. */
export function boulders(banks: readonly (readonly number[])[], height: (x: number, z: number) => number, share: number): Scatter {
  let seed = 97; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), matrices: number[] = [], colours: number[] = [], o = new Object3D(), c = new Color();
  for (const b of banks) for (let i = 0; i + 5 < b.length; i += 3) {
    const dx = b[i + 3]! - b[i]!, dz = b[i + 4]! - b[i + 1]!, L = Math.hypot(dx, dz); if (L < 0.01 || !b[i + 2] || !b[i + 5]) continue; // no width, no rock
    for (let n = Math.floor(L * EACH * share + next()); n > 0; n--) {
      const t = next(), back = (b[i + 2]! + (b[i + 5]! - b[i + 2]!) * t) * next() ** 1.3 - 0.5, x = b[i]! + dx * t + (dz / L) * back, z = b[i + 1]! + dz * t - (dx / L) * back, s = 0.5 + next() * 0.7, wet = back < 1.4 ? 0.42 : 1, tone = (0.7 + next() * 0.6) * wet;
      o.position.set(x, Math.max(WATER, height(x, z)) + s * 0.1, z); o.rotation.set(next() * 0.8, next() * 6.3, next() * 0.8); o.scale.setScalar(s); o.updateMatrix(); matrices.push(...o.matrix.elements); c.setRGB(tone, tone * (wet < 1 ? 1.08 : 1), tone).toArray(colours, colours.length);
    }
  }
  const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { key: 'plain-colour' });
  return new Scatter({ levels: [{ shape: rock(1), from: 14 }, { shape: rock(0), from: 2 }, { shape: null, from: 0 }], material, matrices: new Float32Array(matrices), colours: new Float32Array(colours), tall: 1.2 });
}
