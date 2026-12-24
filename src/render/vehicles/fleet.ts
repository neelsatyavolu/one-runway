// One material for every vehicle and person, and sets of them that can be placed afresh each frame.
import { type BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial } from 'three';
import type { Contacts } from '../contact.ts';
import { patch } from '../shared.ts';

let one: MeshStandardMaterial | null = null;
export const vehicleMaterial = (): MeshStandardMaterial => (one ??= patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 }), {
  key: 'vehicles', vertexPars: 'attribute float paint; attribute float gloss; attribute float lamp; attribute vec3 tint; varying vec4 vKind;', vertex: 'vKind = vec4(1., 1., 1., 0.); vColor.rgb *= mix(vec3(1.), abs(tint), paint); vKind.xyz = vec3(paint, gloss, lamp * step(0., tint.r)); // a negative tint: lights off',
  pars: 'varying vec4 vKind;', color: 'diffuseColor.rgb *= 1. - .3 * smoothstep(.5, 0., vWorld.y) * step(vWorldN.y, .5);',
  surface: 'roughnessFactor = mix(mix(.62, .3, vKind.x), .08, vKind.y);',
  emissive: 'if (vKind.z > 1.5) totalEmissiveRadiance += vec3(2.4, .05, .03) * uDark; else if (vKind.z > .5) totalEmissiveRadiance += vec3(5., 4.6, 3.8) * uDark;',
}));
const c = new Color();
export const tint = (hex: number): readonly [number, number, number] => { c.setHex(hex); return [c.r, c.g, c.b]; };
/** The same paint on a car with its lights off. */
export const unlit = (paint: readonly number[]): readonly number[] => paint.map((v) => -v - 1e-3);
const PLAIN = [1, 1, 1] as const;

/** Sends the first `n` of a set to the graphics card, not the whole of it; or only those after the first `from`, if they are there already. */
export function send(a: InstancedBufferAttribute, n: number, from = 0): void { if (n <= from) return; a.clearUpdateRanges(); a.addUpdateRange(from * a.itemSize, (n - from) * a.itemSize); a.needsUpdate = true; }

/** Up to `most` copies of one shape. Call `clear`, `put` each, then `done`, every frame. */
export class Set3 {
  readonly mesh: InstancedMesh; private n = 0; private readonly most: number; private readonly m: Float32Array; private readonly t: InstancedBufferAttribute;
  constructor(g: BufferGeometry, most: number, shadow = true) {
    this.most = most;
    this.t = new InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); this.t.setUsage(DynamicDrawUsage); g.setAttribute('tint', this.t);
    this.mesh = new InstancedMesh(g, vehicleMaterial(), most); this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.m = this.mesh.instanceMatrix.array as Float32Array;
  }
  /** Where its dark patch on the ground goes, and how far it reaches past the shape. */
  private under: { on: Contacts; x: number; z: number; along: number; across: number; solid: number } | null = null;
  over(on: Contacts, more = 0.35, solid = 1): this { const g = this.mesh.geometry; g.computeBoundingBox(); const { min, max } = g.boundingBox!; this.under = { on, x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, along: (max.x - min.x) / 2 + more, across: (max.z - min.z) / 2 + more, solid }; return this; }
  /** Leaves out what is not worth drawing. */
  sight: ((x: number, z: number) => boolean) | null = null;
  get full(): boolean { return this.n >= this.most; }
  get roomy(): boolean { return this.n < this.most * 0.8; }
  /** A plainer shape for further off, and how to tell. */
  plain: Set3 | null = null; private isFar: ((x: number, z: number) => boolean) | null = null;
  farOff(shape: BufferGeometry, isFar: (x: number, z: number) => boolean): Set3 { this.isFar = isFar; return (this.plain = new Set3(shape, this.most, this.mesh.castShadow)); }
  /** Those put so far stay, through every `clear`, until `forget`. */
  private kept = 0; private fresh = false;
  keep(): void { this.kept = this.n; this.fresh = true; }
  forget(): void { this.kept = 0; this.n = 0; }
  clear(): void { this.n = this.kept; this.plain?.clear(); }
  /** At (x, y, z), nose along (dx, dy, dz), a unit vector. */
  aim(x: number, y: number, z: number, dx: number, dy: number, dz: number, colour: readonly number[] = PLAIN, size = 1): void {
    if (this.n >= this.most) return; const L = Math.hypot(dx, dz) || 1, rx = -dz / L, rz = dx / L, ux = -dy * (dx / L), uz = -dy * (dz / L);
    const m = this.m, i = this.n * 16, t = this.t.array, j = this.n * 3; this.n++; // written out: this runs thousands of times a frame
    m[i] = dx * size; m[i + 1] = dy * size; m[i + 2] = dz * size; m[i + 3] = 0; m[i + 4] = ux * size; m[i + 5] = L * size; m[i + 6] = uz * size; m[i + 7] = 0;
    m[i + 8] = rx * size; m[i + 9] = 0; m[i + 10] = rz * size; m[i + 11] = 0; m[i + 12] = x; m[i + 13] = y; m[i + 14] = z; m[i + 15] = 1; t[j] = colour[0]!; t[j + 1] = colour[1]!; t[j + 2] = colour[2]!;
  }
  put(x: number, z: number, heading: number, colour?: readonly number[], y = 0, size = 1): void {
    if (this.sight && !this.sight(x, z)) return; const c = Math.cos(heading), s = Math.sin(heading), u = this.under; (this.plain && this.isFar!(x, z) ? this.plain : this).aim(x, y, z, c, 0, s, colour, size);
    if (u) u.on.put(x + c * u.x - s * u.z, z + s * u.x + c * u.z, heading, u.along, u.across, 0.62, u.solid);
  }
  done(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; const from = this.fresh ? 0 : this.kept; this.fresh = false; send(this.mesh.instanceMatrix, this.n, from); send(this.t, this.n, from); this.plain?.done(); }
}
