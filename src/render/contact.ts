// The soft dark patch under everything that stands on the ramp. Sun shadows miss it, and at night, with no sun,
// carts and people would seem to float without it.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial } from 'three';
import { send } from './vehicles/fleet.ts';

export class Contacts {
  readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>; private n = 0; private readonly most: number; private readonly m: Float32Array; private readonly k: InstancedBufferAttribute;
  constructor(most: number) {
    this.most = most; const g = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.k = new InstancedBufferAttribute(new Float32Array(most * 2), 2); this.k.setUsage(DynamicDrawUsage); g.setAttribute('kind', this.k);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `attribute vec2 kind; varying vec2 at; varying float dark; varying float solid;
        void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); at = position.xz; solid = kind.y;
          dark = kind.x * (1. - smoothstep(250., 700., distance(w.xyz, cameraPosition))); gl_Position = projectionMatrix * viewMatrix * w; }`,
      // a rounded box that is solid to the middle for a cart, or falls away evenly for something high up
      fragmentShader: /* glsl */ `varying vec2 at; varying float dark; varying float solid;
        void main() { vec2 q = abs(at); float r = mix(length(q), length(pow(q, vec2(4.))), solid); gl_FragColor = vec4(0., 0., 0., dark * (1. - smoothstep(mix(0., .25, solid), 1., r))); }`,
    }), most);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.m = this.mesh.instanceMatrix.array as Float32Array;
  }
  private kept = 0;
  /** Those put so far stay, through every `clear`, until `forget`. */
  keep(): void { this.kept = this.n; }
  forget(): void { this.kept = this.n = 0; }
  clear(): void { this.n = this.kept; }
  /** Centred on (x, z), reaching `along` and `across` either way from there. */
  put(x: number, z: number, heading: number, along: number, across: number, dark: number, solid: number, y = 0.03): void {
    if (this.n >= this.most) return; const c = Math.cos(heading), s = Math.sin(heading);
    this.m.set([c * along, 0, s * along, 0, 0, 1, 0, 0, -s * across, 0, c * across, 0, x, y, z, 1], this.n * 16); this.k.setXY(this.n, dark, solid); this.n++;
  }
  done(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { send(this.mesh.instanceMatrix, this.n); send(this.k, this.n); } }
}
