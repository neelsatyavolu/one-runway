// Containers on their dollies and road trailers standing about in San Francisco's cargo yards, each where the photograph shows one.
import type { BufferGeometry } from 'three';
import { Object3D } from 'three';
import { Scatter } from './scatter.ts';
import { tint, unlit, vehicleMaterial } from './vehicles/fleet.ts';
import { container } from './vehicles/ramp.ts';
import { createShape } from './vehicles/solid.ts';

const STEEL = '#4a4d50', TYRE = '#141416';
/** A container as a painted box, for further off. */
function crate(): BufferGeometry { const s = createShape(); s.box([-1.7, 1.7], [0.3, 0.52], [-1.2, 1.2], STEEL); s.box([-0.78, 0.78], [0.54, 2.14], [-1.15, 1.15], null); return s.build(); }
function trailer(fine: boolean): BufferGeometry {
  const s = createShape(); s.box([-6.8, 6.8], [1.2, 3.95], [-1.25, 1.25], null);
  if (fine) { for (let x = -6; x <= 6; x += 1.2) for (const z of [[-1.29, -1.25], [1.25, 1.29]] as [number, number][]) s.box([x, x + 0.08], [1.25, 3.9], z, '#c9cbcc'); s.box([-6.7, 6.7], [1.02, 1.2], [-1.2, 1.2], STEEL); for (const z of [[-0.9, -0.76], [0.76, 0.9]] as [number, number][]) s.box([3.8, 3.95], [0, 1.05], z, STEEL); }
  for (const x of [-5.5, -4.2]) for (const z of [[-1.2, -0.7], [0.7, 1.2]] as [number, number][]) s.box([x, x + 1], [0, 1], z, TYRE);
  return s.build();
}
/** `list`: x, z, heading in hundredths, 0 for a container or 1 for a trailer, and its colour. */
export function stores(list: readonly number[], height: (x: number, z: number) => number, share: number): Scatter[] {
  const material = vehicleMaterial(), o = new Object3D();
  return [0, 1].map((kind) => {
    const at: number[] = []; for (let i = 0; i < list.length; i += 5) if (list[i + 3] === kind && ((i / 5) * 0.618) % 1 < share) at.push(i);
    const matrices = new Float32Array(at.length * 16), colours = new Float32Array(at.length * 3);
    at.forEach((i, n) => {
      const x = list[i]!, z = list[i + 1]!; o.position.set(x, height(x, z) + 0.02, z); o.rotation.y = -list[i + 2]! / 100; o.updateMatrix(); o.matrix.toArray(matrices, n * 16); colours.set(unlit(tint(list[i + 4]!)), n * 3);
    });
    return new Scatter({ levels: kind ? [{ shape: trailer(true), from: 30 }, { shape: trailer(false), from: 2 }, { shape: null, from: 0 }] : [{ shape: container(), from: 34 }, { shape: crate(), from: 2 }, { shape: null, from: 0 }], material, matrices, colours, tall: kind ? 4 : 2.1, tile: 80, tint: 'tint' });
  });
}
