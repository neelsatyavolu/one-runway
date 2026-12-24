// Thousands of the same small thing (trees, hedges, parked cars): the ground is cut into tiles, tiles out of view are left
// out, and each tile takes a plainer shape the smaller it looks.
import { type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, type PerspectiveCamera } from 'three';

/** A shape (or null: too small to see), and the least height on screen, in pixels, at which it is used. */
export interface Level { shape: BufferGeometry | null; from: number }
/** `matrices` 16 numbers each, `colours` 3 each; `tall` is the usual height in metres. `tint` names the attribute that takes the colour, if not three's own; `also` is one more of 3 numbers each. */
export interface Things { levels: readonly Level[]; material: Material; matrices: Float32Array; colours: Float32Array; tall: number; tile?: number; shadow?: boolean; tint?: string; also?: { name: string; values: Float32Array } }
interface Tile { first: number; count: number; x: number; y: number; z: number; r: number }

/** The four side planes of what a camera sees, as (nx, ny, nz, d) pointing inwards. */
export function sides(camera: PerspectiveCamera): number[][] {
  const e = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, row = (i: number) => [e[i]!, e[i + 4]!, e[i + 8]!, e[i + 12]!], w = row(3);
  return [0, 1].flatMap((i) => [1, -1].map((s) => { const p = row(i).map((v, k) => w[k]! + s * v), l = Math.hypot(p[0]!, p[1]!, p[2]!) || 1; return p.map((v) => v / l); }));
}
export const inside = (planes: readonly number[][], x: number, y: number, z: number, r: number): boolean => { for (const p of planes) if (p[0]! * x + p[1]! * y + p[2]! * z + p[3]! < -r) return false; return true; };
/** The level for something this many pixels tall: levels run from fine to plain, and the last takes the rest. */
export const levelFor = (levels: readonly { from: number }[], size: number): number => { const i = levels.findIndex((l) => size >= l.from); return i < 0 ? levels.length - 1 : i; };

/** Where the shadow of a thing one metre tall ends, from its foot. A thing out of view may still throw one into it. */
export interface Cast { x: number; z: number }
const NONE: Cast = { x: 0, z: 0 };
/** Is any of a ball, or of the way it is swept along (x, z), in view? */
export const swept = (planes: readonly number[][], x: number, y: number, z: number, r: number, sx: number, sz: number): boolean => { for (const p of planes) { const d = p[0]! * x + p[1]! * y + p[2]! * z + p[3]!; if (Math.max(d, d + p[0]! * sx + p[2]! * sz) < -r) return false; } return true; };
/** Is a thing this tall, standing at (x, z), worth drawing: big enough on the screen, and it or its shadow in view? */
export interface Sight { (x: number, z: number, tall: number): boolean; /** How many pixels a metre there takes. */ pixels(x: number, z: number): number }
export const sight = (planes: readonly number[][], eye: { x: number; y: number; z: number }, pixels: number, cast: Cast = NONE): Sight => {
  const size = (x: number, z: number) => pixels / Math.hypot(x - eye.x, eye.y, z - eye.z);
  return Object.assign((x: number, z: number, tall: number) => tall * size(x, z) > 1.6 && swept(planes, x, tall / 2, z, tall * 0.6 + 2, cast.x * tall, cast.z * tall), { pixels: size });
};
/** Can a ball throw a shadow onto the shadow map? */
export type Shade = (x: number, y: number, z: number, r: number) => boolean;
/** The map is a square of this half width facing the light, its middle over `at`. */
export function shade(at: { x: number; z: number }, light: { x: number; y: number; z: number }, half: number): Shade {
  const l = Math.hypot(light.x, light.z) || 1, rx = light.z / l, rz = -light.x / l, ux = light.y * rz, uy = light.z * rx - light.x * rz, uz = -light.y * rx;
  return (x, y, z, r) => Math.abs((x - at.x) * rx + (z - at.z) * rz) < half + r && Math.abs((x - at.x) * ux + y * uy + (z - at.z) * uz) < half + r;
}
export class Scatter {
  readonly group = new Group();
  private readonly meshes: (InstancedMesh | null)[]; private readonly tints: (InstancedBufferAttribute | null)[] = []; private readonly tiles: Tile[] = []; private readonly things: Things; private was = ''; private readonly more: (InstancedBufferAttribute | null)[] = [];
  constructor(things: Things) {
    const size = things.tile ?? 160, n = things.matrices.length / 16, cells = new Map<string, number[]>(), m = things.matrices;
    for (let i = 0; i < n; i++) { const k = `${Math.floor(m[i * 16 + 12]! / size)},${Math.floor(m[i * 16 + 14]! / size)}`, c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); }
    const matrices = new Float32Array(n * 16), colours = new Float32Array(n * 3), more = things.also && new Float32Array(n * 3); let at = 0; // the same things, tile by tile, so that a tile is one copy
    for (const list of cells.values()) {
      const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], first = at;
      for (const i of list) { matrices.set(m.subarray(i * 16, i * 16 + 16), at * 16); colours.set(things.colours.subarray(i * 3, i * 3 + 3), at * 3); more?.set(things.also!.values.subarray(i * 3, i * 3 + 3), at * 3); at++; for (let k = 0; k < 3; k++) { const v = m[i * 16 + 12 + k]!; low[k] = Math.min(low[k]!, v); high[k] = Math.max(high[k]!, v); } }
      const [x, y, z] = low.map((v, k) => (v + high[k]!) / 2) as [number, number, number]; this.tiles.push({ first, count: list.length, x, y, z, r: Math.hypot(high[0]! - x, high[1]! - y, high[2]! - z) + things.tall });
    }
    this.things = { ...things, matrices, colours, ...(more && { also: { name: things.also!.name, values: more } }) };
    this.meshes = things.levels.map(({ shape }) => {
      if (!shape) { this.tints.push(null); this.more.push(null); return null; }
      const mesh = new InstancedMesh(shape, things.material, n), tint = new InstancedBufferAttribute(new Float32Array(n * 3), 3);
      if (things.tint) shape.setAttribute(things.tint, tint); else mesh.instanceColor = tint; this.tints.push(tint);
      const second = things.also ? new InstancedBufferAttribute(new Float32Array(n * 3), 3) : null; this.more.push(second); if (second) { second.setUsage(DynamicDrawUsage); shape.setAttribute(things.also!.name, second); }
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); tint.setUsage(DynamicDrawUsage); mesh.castShadow = things.shadow ?? true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; this.group.add(mesh); return mesh;
    });
  }
  /** `pixels`: how many a thing one metre tall takes at one metre. Copies only when some tile comes, goes or changes its shape. */
  update(planes: readonly number[][], eye: { x: number; y: number; z: number }, pixels: number, cast: Cast = NONE, shades: Shade | null = null): void {
    const { levels, tall, matrices, colours, shadow = true, also } = this.things, pick: number[] = [], casts: boolean[] = []; let now = '';
    for (const t of this.tiles) {
      const far = Math.max(1, Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z) - t.r), level = swept(planes, t.x, t.y, t.z, t.r, shadow ? cast.x * tall * 1.3 : 0, shadow ? cast.z * tall * 1.3 : 0) ? levelFor(levels, (tall * pixels) / far) : -1;
      const casting = shadow && level >= 0 && (!shades || shades(t.x, t.y, t.z, t.r)); pick.push(level); casts.push(casting); now += String.fromCharCode(level * 2 + 66 + (casting ? 1 : 0));
    }
    if (now === this.was) return; this.was = now;
    // those that throw a shadow onto the map come first, so the map is drawn from them alone
    const n = this.meshes.map(() => 0), dark = this.meshes.map(() => 0);
    for (const casting of [true, false]) { this.tiles.forEach((t, i) => {
      const l = pick[i]!, mesh = this.meshes[l]; if (!mesh || casts[i] !== casting) return; const k = n[l]!;
      (mesh.instanceMatrix.array as Float32Array).set(matrices.subarray(t.first * 16, (t.first + t.count) * 16), k * 16); (this.tints[l]!.array as Float32Array).set(colours.subarray(t.first * 3, (t.first + t.count) * 3), k * 3); if (also) (this.more[l]!.array as Float32Array).set(also.values.subarray(t.first * 3, (t.first + t.count) * 3), k * 3); n[l] = k + t.count;
    }); if (casting) n.forEach((v, l) => { dark[l] = v; }); }
    this.meshes.forEach((mesh, l) => {
      if (!mesh) return; mesh.count = n[l]!; mesh.visible = mesh.count > 0; if (!mesh.count) return; const all = mesh.count, some = dark[l]!; mesh.castShadow = some > 0; mesh.onBeforeShadow = () => { mesh.count = some; }; mesh.onAfterShadow = () => { mesh.count = all; };
      for (const [a, size] of [[mesh.instanceMatrix, 16], [this.tints[l]!, 3], [this.more[l], 3]] as const) { if (!a) continue; a.clearUpdateRanges(); a.addUpdateRange(0, mesh.count * size); a.needsUpdate = true; }
    });
  }
}
