// One material for every vehicle and person, and sets of them that can be placed afresh each frame.
import { type BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial } from 'three';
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

/** Up to `most` copies of one shape. Call `clear`, `put` each, then `done`, every frame. */
export class Set3 {
  readonly mesh: InstancedMesh; private n = 0; private readonly most: number; private readonly m: Float32Array; private readonly t: InstancedBufferAttribute;
  constructor(g: BufferGeometry, most: number, shadow = true) {
    this.most = most;
    this.t = new InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); this.t.setUsage(DynamicDrawUsage); g.setAttribute('tint', this.t);
    this.mesh = new InstancedMesh(g, vehicleMaterial(), most); this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.m = this.mesh.instanceMatrix.array as Float32Array;
  }
  get full(): boolean { return this.n >= this.most; }
  get roomy(): boolean { return this.n < this.most * 0.8; }
  clear(): void { this.n = 0; }
  /** At (x, y, z), nose along (dx, dy, dz), a unit vector. */
  aim(x: number, y: number, z: number, dx: number, dy: number, dz: number, colour: readonly number[] = PLAIN, size = 1): void {
    if (this.n >= this.most) return; const L = Math.hypot(dx, dz) || 1, rx = -dz / L, rz = dx / L, ux = -dy * (dx / L), uz = -dy * (dz / L);
    this.m.set([dx * size, dy * size, dz * size, 0, ux * size, L * size, uz * size, 0, rx * size, 0, rz * size, 0, x, y, z, 1], this.n * 16); this.t.array.set(colour as number[], this.n * 3); this.n++;
  }
  put(x: number, z: number, heading: number, colour?: readonly number[], y = 0, size = 1): void { this.aim(x, y, z, Math.cos(heading), 0, Math.sin(heading), colour, size); }
  done(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.t.needsUpdate = true; }
}
