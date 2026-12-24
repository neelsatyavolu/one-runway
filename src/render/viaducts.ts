// San Francisco's raised railways: the people mover round the terminals and out to the car hire centre, and the BART line that
// comes in over the freeway. Tracks and columns are surveyed (tools/flightline/rails.py); the decks are swept along them here.
import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

/** `p`: x, z and height over the lie of the land, over and over. `k`: 0 people mover, 1 railway on a viaduct, 2 railway on the ground, 3 railway on a bank. */
export interface Track { k: 0 | 1 | 2 | 3; p: number[] }
/** Where trains run: corners like a track's, metres along to every stop, and how far short of either end a train turns back. */
export interface Run { p: number[]; stops: number[]; back: number }
/** `columns`: x, z, height of the top, half the crosshead's length, radius, and the way the crosshead lies. */
export interface Rails { tracks: Track[]; columns: number[]; mover: Run[]; bart: [into: Run, out: Run][] }
type Height = (x: number, z: number) => number;
/** A strip along the deck, from one place in its cross-section to another: metres to the right, metres up. */
type Strip = readonly [from: readonly [number, number], to: readonly [number, number], colour: RGB];

const CONCRETE: RGB = [0.5, 0.49, 0.46], UNDER: RGB = [0.4, 0.39, 0.37], PATH: RGB = [0.34, 0.33, 0.31], STEEL: RGB = [0.2, 0.17, 0.15], BED: RGB = [0.3, 0.27, 0.24], SEA = -3.4;
const mirrored = (strips: readonly Strip[]): Strip[] => strips.flatMap(([a, b, c]) => [[a, b, c] as const, [[-b[0], b[1]], [-a[0], a[1]], c] as const]);
/** A slab with splayed webs and a wall on either side; strips run clockwise seen along the track. */
const deck = (half: number, deep: number, wall: number, thick: number): Strip[] => {
  const under = half * 0.6, inner = half - thick;
  return [...mirrored([[[inner, 0], [inner, wall], CONCRETE], [[inner, wall], [half, wall], CONCRETE], [[half, wall], [half, -0.35], CONCRETE], [[half, -0.35], [under, -deep], UNDER]]), [[under, -deep], [-under, -deep], UNDER]];
};
const SECTIONS: Record<Track['k'], Strip[]> = {
  0: [...deck(1.85, 1.45, 0.42, 0.24), [[-1.61, 0], [1.61, 0], CONCRETE], ...mirrored([[[0.68, 0.14], [1.22, 0.14], PATH]]), [[-0.12, 0.32], [0.12, 0.32], STEEL]],
  1: [...deck(2.4, 1.6, 0.8, 0.3), [[-2.1, 0], [2.1, 0], CONCRETE], [[-1.25, 0.1], [1.25, 0.1], BED], ...mirrored([[[0.73, 0.28], [0.83, 0.28], STEEL]])],
  3: [...mirrored([[[2.4, 0], [2.4, -5], UNDER]]), [[-2.4, 0], [2.4, 0], BED], ...mirrored([[[0.73, 0.28], [0.83, 0.28], STEEL]])],
  2: [[[-2.6, -0.5], [-1.7, 0.02], BED], [[-1.7, 0.02], [1.7, 0.02], BED], [[1.7, 0.02], [2.6, -0.5], BED], ...mirrored([[[0.73, 0.22], [0.83, 0.22], STEEL]])],
};
/** The track's corners in the world, and at each the way to the right, longer at a bend so that the deck keeps its width. */
export function laid(t: Track, height: Height): { at: Vector3; right: Vector3 }[] {
  const pts = Array.from({ length: t.p.length / 3 }, (_, i) => { const x = t.p[i * 3]!, z = t.p[i * 3 + 1]!; return new Vector3(x, Math.max(height(x, z), SEA) + t.p[i * 3 + 2]!, z); });
  const side = pts.slice(1).map((b, i) => new Vector3(-(b.z - pts[i]!.z), 0, b.x - pts[i]!.x).normalize());
  return pts.map((at, i) => { const a = side[Math.max(0, i - 1)]!, b = side[Math.min(side.length - 1, i)]!, right = a.clone().add(b).normalize(); return { at, right: right.multiplyScalar(1 / Math.max(0.6, right.dot(b))) }; });
}
function sweep(b: Builder, t: Track, height: Height): void {
  const line = laid(t, height), put = (i: number, [x, y]: readonly [number, number]) => line[i]!.at.clone().addScaledVector(line[i]!.right, x).add(new Vector3(0, y, 0));
  for (let i = 0; i + 1 < line.length; i++) for (const [from, to, colour] of SECTIONS[t.k]) {
    const x = to[0] - from[0], y = to[1] - from[1], l = Math.hypot(x, y), side = line[i]!.right.clone().add(line[i + 1]!.right).normalize(), out = side.multiplyScalar(-y / l).add(new Vector3(0, x / l, 0));
    b.quad(put(i, to), put(i + 1, to), put(i + 1, from), put(i, from), out, colour, [0, 0, 0, 1, 1, 1, 1, 0]);
  }
}
export function viaducts(rails: Rails, height: Height): Mesh {
  const b = new Builder(); b.tag = 0.6; for (const t of rails.tracks) sweep(b, t, height);
  for (let i = 0; i < rails.columns.length; i += 6) {
    const [x, z, up, half, r, turn] = rails.columns.slice(i, i + 6) as [number, number, number, number, number, number], low = Math.max(height(x, z), SEA), top = low + up;
    b.tube(x, low - 0.4, z, r, up - 0.4, CONCRETE, r, 12).box(x, top - 0.8, z, half * 2, 0.8, r * 1.9, CONCRETE, turn);
  }
  const mesh = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: 'concrete', color: 'diffuseColor.rgb *= .82 + .3 * texture2D(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y * 3.) / 19.).b;' }));
  mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
