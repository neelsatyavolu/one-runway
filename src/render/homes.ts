// The neighbourhoods under the flight path: thousands of small homes drawn from two shapes, one with a
// hipped roof and one flat. Built by tools/build_homes.py from OpenStreetMap.
import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial, Object3D } from 'three';
import { Scatter } from './scatter.ts';
import { patch } from './shared.ts';
import { ATL, SFO, SURVEYED } from './site.ts';

/** `homes`: x, z, length and depth in decimetres, heading in hundredths, height in decimetres, roof colour, 1 for a flat roof. */
export interface Homes { homes: readonly number[]; blocks: readonly { p: number[]; h: number; c: [number, number, number]; pier?: 1 }[]; trees: readonly number[] }
const STEP = 8, EAVE = 0.68, SINK = 0.5;

/** One metre long, deep and high above the ground, going half as far again below it for slopes. */
function shape(flat: boolean): BufferGeometry {
  const at: number[] = [], top = flat ? 1 : EAVE, e = 0.54, r = 0.24;
  const face = (...p: readonly (readonly [number, number, number])[]) => { for (let i = 2; i < p.length; i++) at.push(...p[0]!, ...p[i - 1]!, ...p[i]!); };
  const wall = (ax: number, az: number, bx: number, bz: number) => face([ax, -SINK, az], [bx, -SINK, bz], [bx, top, bz], [ax, top, az]);
  wall(-0.5, 0.5, 0.5, 0.5); wall(0.5, 0.5, 0.5, -0.5); wall(0.5, -0.5, -0.5, -0.5); wall(-0.5, -0.5, -0.5, 0.5);
  if (flat) face([-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]);
  else {
    face([-e, EAVE, e], [e, EAVE, e], [r, 1, 0], [-r, 1, 0]); face([e, EAVE, -e], [-e, EAVE, -e], [-r, 1, 0], [r, 1, 0]);
    face([e, EAVE, e], [e, EAVE, -e], [r, 1, 0]); face([-e, EAVE, -e], [-e, EAVE, e], [-r, 1, 0]);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.computeVertexNormals(); g.setAttribute('crown', new Float32BufferAttribute(new Float32Array(at.length / 3).fill(top), 1)); return g;
}
// San Diego's stucco and tiles; Atlanta's brick and pale boards under grey shingles; San Francisco's suburbs are paler, under grey and brown shingles, and their roofs keep more of the tone they were measured at
const WALLS = ATL ? [0x8d5a48, 0xa06a55, 0xd9d6cc, 0xe4e2dc, 0x7e5143, 0xc9c2b2, 0xb7bab6, 0xa89c88] : SFO ? [0xe0deda, 0xcfccc4, 0xc6c7c5, 0xd9d6cf, 0xb9c1c4, 0xc8c2b5, 0xe6e5e2, 0xafb0ac, 0xbdc3bc, 0xb3aba0] : [0xd9cfbd, 0xe6e0d2, 0xcbb99b, 0xb9b4a6, 0xd8c3a5, 0xc7cdc9, 0xe9e6de, 0xb08f74];
const TILES = ATL ? [0x4b4a48, 0x5b5650, 0x6a655d, 0x45474a, 0x7a746a, 0x5c4f46, 0x66625e] : SFO ? [0x57544f, 0x6b6156, 0x7b766d, 0x4d4b49, 0x85796a, 0x6a564a, 0x736f69] : [0x8a4a30, 0x77563f, 0x6b6259, 0x9a5a3c, 0x59544f, 0x7d7468];

const material = () => patch(new MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.7 }), {
  key: 'homes', vertexPars: 'varying vec3 vAt; varying vec3 vRoof; varying float vWall; varying float vSeed; varying float vTall; attribute vec3 roof; attribute float crown;',
  vertex: `vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vAt = vec3((abs(normal.x) > .5 ? position.z * size.z : position.x * size.x), position.y * size.y, abs(normal.x) > .5 ? size.z : size.x);
    vTall = crown * size.y; vWall = 1. - step(.2, normal.y); vRoof = roof; vSeed = fract(instanceMatrix[3].x * .137 + instanceMatrix[3].z * .071);`,
  pars: 'varying vec3 vAt; varying vec3 vRoof; varying float vWall; varying float vSeed; varying float vTall; float gPane = 0.; float gLit = 0.;',
  color: `if (vWall > .5) {
      float n = max(1., floor(vAt.z / 3.1)), u = (vAt.x / vAt.z + .5) * n, floors = max(1., floor(vTall / 2.9 + .5)), high = vTall / floors, storey = floor(vAt.y / high), v = (vAt.y - storey * high) * 2.9 / high; vec2 w = vec2(fwidth(u) * 3.1, fwidth(vAt.y)); float cell = hash12(vec2(floor(u), storey) + vSeed * 91.);
      float side = (1. - smoothstep(.62 - max(w.x, .03), .62, abs(fract(u) - .5) * 3.1)), up = smoothstep(.9, .9 + max(w.y, .03), v) * (1. - smoothstep(2.15 - max(w.y, .03), 2.15, v)); gPane = side * up * step(.22, cell) * step(0., vAt.y); gLit = cell;
      diffuseColor.rgb *= .86 + .28 * texture2D(uNoise, vec2(vAt.x, vAt.y) / 5. + vSeed).b; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .037, .045), gPane);
    } else { diffuseColor.rgb = vRoof * (.75 + .5 * texture2D(uNoise, vWorld.xz / 6.).b); diffuseColor.rgb *= 1. - .22 * stripe(vWorld.y, .34, 0., .07) * shown(.3); }`,
  surface: 'roughnessFactor = mix(roughnessFactor, .15, gPane);',
  emissive: `if (uDark > .01 && gPane > 0.) totalEmissiveRadiance += mix(vec3(1., .66, .34), vec3(1., .86, .62), fract(gLit * 57.)) * gPane * step(1. - .34 * uWindows, fract(gLit * 13. + vSeed)) * uDark * (.5 + .6 * fract(gLit * 31.));`,
});

/** Trees of the same streets, as x, height, z. */
export const yardTrees = (file: Homes, height: (x: number, z: number) => number): number[] => Array.from({ length: file.trees.length / 2 }, (_, i) => [file.trees[i * 2]!, height(file.trees[i * 2]!, file.trees[i * 2 + 1]!), file.trees[i * 2 + 1]!]).flat();

export function homes(file: Homes, height: (x: number, z: number) => number, share: number): Scatter[] {
  const list = Array.from({ length: file.homes.length / STEP }, (_, i) => file.homes.slice(i * STEP, i * STEP + STEP) as [number, number, number, number, number, number, number, number]).filter((_, i) => (i * 0.618) % 1 < share);
  const m = material(), o = new Object3D(), c = new Color();
  return [0, 1].map((flat) => {
    const set = list.filter((h) => h[7] === flat), matrices = new Float32Array(set.length * 16), colours = new Float32Array(set.length * 3), roof = new Float32Array(set.length * 3);
    set.forEach(([x, z, w, d, turn, h, tone], i) => {
      o.position.set(x, height(x, z), z); o.rotation.y = -turn / 100; o.scale.set(w / 10, h / 10, d / 10); o.updateMatrix(); o.matrix.toArray(matrices, i * 16);
      const n = Math.abs(Math.sin(x * 12.9 + z * 78.2)); c.setHex(WALLS[Math.floor(n * WALLS.length)]!).toArray(colours, i * 3);
      c.setHex(tone); if (!flat) c.lerp(new Color(TILES[Math.floor(n * 97) % TILES.length]!), SURVEYED ? 0.5 : 0.6); c.toArray(roof, i * 3);
    });
    return new Scatter({ levels: [{ shape: shape(flat === 1), from: 0 }], material: m, matrices, colours, tall: 9, tile: 320, also: { name: 'roof', values: roof } });
  });
}
