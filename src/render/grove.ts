// The trees on San Francisco's own land, each where the survey found it and as tall: the dark pines and cypresses between
// the roads to the terminals, and the round street trees beside them.
import { Color, IcosahedronGeometry, Matrix4, Object3D, Vector3, type BufferGeometry } from 'three';
import { LEAF, leafyCrown } from './leaves.ts';
import { type Level, Scatter } from './scatter.ts';
import { ATL } from './site.ts';
import { Builder } from './solids.ts';
import { crown, speck, treeMaterial } from './trees.ts';

const roll = (k: number): number => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** One metre tall: a trunk, then a ragged spire of dark lumps, broadest a third of the way up. `cards` adds sprays of needles. */
function conifer(rings: number, detail: number, cards: number): BufferGeometry {
  const b = new Builder(); b.tube(0, 0, 0, 0.02, 0.3, [0.1, 0.075, 0.055], 0.014, detail ? 6 : 3);
  for (let n = 0; n < rings; n++) {
    const t = n / rings, wide = 0.2 * (1 - t) ** 0.75 * (0.75 + 0.5 * Math.min(1, t * 5)) + 0.02, y = 0.13 + 0.8 * t, tall = 0.72 / rings + 0.05, a = n * 2.4;
    const g = new IcosahedronGeometry(1, detail), p = g.getAttribute('position'), nor = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), h = p.getY(i), z = p.getZ(i), k = 0.86 + 0.3 * Math.abs(Math.sin(x * 6.1 + n * 1.7) * Math.sin(z * 5.3 + h * 4.1));
      p.setXYZ(i, Math.cos(a) * 0.02 + x * wide * k, y + h * tall * k, Math.sin(a) * 0.02 + z * wide * k); nor.setXYZ(i, x, h * 0.6 + 0.25, z);
    }
    g.deleteAttribute('uv'); const s = 0.72 + 0.4 * t; b.add(g, [0.034 * s, 0.056 * s, 0.026 * s]);
    b.tag = LEAF;
    for (let i = 0; i < cards; i++) { // needles standing out and a little down, in the light at their tips
      const k = n * 100 + i, u = (i * 2.39996 + n) % 6.283, up = roll(k) * 1.7 - 0.8, f = Math.sqrt(Math.max(0, 1 - up * up * 0.8)), r = wide * f * (0.92 + 0.25 * roll(k + 0.2)), size = 0.035 + 0.025 * roll(k + 0.4), lit = 0.6 + 0.7 * roll(k + 0.6);
      const c = [Math.cos(u) * r, y + up * tall, Math.sin(u) * r] as const, out = new Vector3(Math.cos(u), 0.3, Math.sin(u)).normalize(), side = [-Math.sin(u) * size, 0, Math.cos(u) * size] as const, tip = [Math.cos(u) * size * 1.4, -size * 0.7, Math.sin(u) * size * 1.4] as const;
      const at = (q: number, v: number): Vector3 => new Vector3(c[0] + side[0] * q + tip[0] * v, c[1] + side[1] * q + tip[1] * v, c[2] + side[2] * q + tip[2] * v);
      b.quad(at(-1, -0.6), at(-1, 1), at(1, 1), at(1, -0.6), out, [0.05 * lit, 0.085 * lit, 0.036 * lit], [k, 0, k, 1, k + 1, 1, k + 1, 0]);
    }
    b.tag = 1;
  }
  return b.build();
}
/** Trees of woods far off are seen from a kilometre at least: plain shapes, in wide tiles. */
const WOOD = { from: 2, tile: 420 };
/** `list`: x, z, height, and 1 for a conifer or 2 for a clump of several, four numbers a tree. `far`: woods beyond the airport. */
export function grove(list: readonly number[], height: (x: number, z: number) => number, share: number, far = false): Scatter[] {
  const round = 1 / 2.6, squat = (g: BufferGeometry): BufferGeometry => g.applyMatrix4(new Matrix4().makeScale(round, round, round)), material = treeMaterial(), o = new Object3D(), c = new Color();
  const shapes = [
    [{ shape: squat(leafyCrown()), from: 105 }, { shape: squat(crown(true)), from: 34 }, { shape: squat(crown(false)), from: 17 }, { shape: squat(crown(false, true)), from: 7 }, { shape: squat(crown(false, true, true)), from: 3.6 }, { shape: squat(speck()), from: 0 }],
    [{ shape: conifer(7, 2, 44), from: 90 }, { shape: conifer(6, 1, 12), from: 30 }, { shape: conifer(4, 1, 0), from: 19 }, { shape: conifer(4, 0, 0), from: 9 }, { shape: conifer(2, 0, 0), from: 0 }]].map((l): Level[] => (far ? [...l.slice(l.length - WOOD.from), { shape: null, from: -1 }] : l));
  if (far) shapes.push([{ shape: squat(speck()), from: 1.4 }, { shape: null, from: 0 }]);
  return shapes.map((levels, cone) => {
    const at: number[] = []; for (let i = 0; i < list.length; i += 4) if (list[i + 3] === cone && (i / 4) % 100 / 100 <= share) at.push(i);
    const matrices = new Float32Array(at.length * 16), colours = new Float32Array(at.length * 3);
    at.forEach((i, n) => {
      const x = list[i]!, z = list[i + 1]!, tall = list[i + 2]!, r = roll(i), wide = cone === 2 ? 27 + 7 * r : cone ? tall * (0.95 + 0.35 * r) : Math.min(tall, far ? 19 : ATL ? 15 : 11) * (0.95 + 0.3 * r);
      o.position.set(x, height(x, z) - 0.15, z); o.rotation.y = i * 2.4; o.scale.set(wide, tall, wide); o.updateMatrix(); o.matrix.toArray(matrices, n * 16); c.setRGB(0.8 + r * 0.45, 0.85 + r * 0.35, 0.8 + r * 0.4).toArray(colours, n * 3);
    });
    return new Scatter({ levels, material, matrices, colours, tall: far ? 20 : 14, ...(far && { tile: WOOD.tile, shadow: false }) });
  });
}
