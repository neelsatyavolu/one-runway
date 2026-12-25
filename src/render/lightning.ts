// A flash over the field, a glow in the cloud where it came from, and the bolt itself.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, type Scene, ShaderMaterial, Vector3, type Vector4 } from 'three';
import { type Strike, Watch } from '../sim/storm.ts';
import type { World } from '../sim/world.ts';
import { shared } from './shared.ts';

const JOINTS = 34, MOST = 150, BASE = 1300, LONG = 0.75;
/** Two strokes and no more: quick repeated flashes are hard on some eyes. */
export const flash = (t: number): number => (t < 0 || t > LONG ? 0 : Math.max(Math.exp(-t * 11), t < 0.17 ? 0 : 0.7 * Math.exp(-(t - 0.17) * 7)) * (1 - t / LONG));

export class Lightning {
  private readonly bolt: Mesh; private readonly u = { uBright: { value: 0 } }; private readonly watch = new Watch();
  private readonly places = new Float32Array(MOST * 12); private readonly glow: Vector4; private readonly calm: boolean;
  private left = Infinity; private strength = 0;
  /** `glow`: the sky's: which way the flash is, and how bright. `calm`: whoever asked for less motion gets no flashes. */
  constructor(scene: Scene, glow: Vector4, calm: boolean) {
    this.glow = glow; this.calm = calm;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.places, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('side', new BufferAttribute(Float32Array.from({ length: MOST * 4 }, (_, i) => (i % 2 ? 1 : -1)), 1));
    g.setIndex(Array.from({ length: MOST }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 4 + k)).flat());
    this.bolt = new Mesh(g, new ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'attribute float side; varying float vSide; void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uBright; varying float vSide; void main() { gl_FragColor = vec4(vec3(.8, .86, 1.) * uBright * max(0., 1. - vSide * vSide), 1.); }' }));
    this.bolt.frustumCulled = false; this.bolt.renderOrder = 24; this.bolt.visible = false; scene.add(this.bolt);
  }
  /** Gives how much brighter the whole picture is for the moment. */
  update(w: World, dt: number, eye: Vector3): number {
    const s = this.watch.look(w); if (this.watch.jumped) this.left = Infinity; if (s && !this.calm) this.strike(s, eye);
    this.left += dt; const now = flash(this.left) * this.strength;
    this.bolt.visible = now > 0.004; this.u.uBright.value = 16 * now; this.glow.w = now;
    return 0.5 * now;
  }
  private strike(s: Strike, eye: Vector3): void {
    const at = new Vector3(Math.cos(s.way) * s.far, 0, Math.sin(s.way) * s.far), way = at.clone().sub(eye); way.y = 0; const off = way.length(); way.normalize();
    this.left = 0; this.strength = Math.exp(-off * shared.uHaze.value * 0.8) * 1.5; this.glow.set(way.x, 0.16, way.z, 0);
    // drawn flat, square to the line of sight: from this far nobody can tell
    const { places } = this, wide = off / 900; let n = 0, seed = s.seed * 7919 + 13; const next = (): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 16777216; };
    const limb = (x: number, y: number, joints: number, lean: number, thick: number): void => {
      for (let i = 0; i < joints && y > 0 && n < MOST; i++) {
        const x2 = x + (next() - 0.5 + lean) * 62, y2 = Math.max(0, y - (BASE / JOINTS) * (0.6 + next() * 0.8));
        [[x - thick, y], [x + thick, y], [x2 - thick, y2], [x2 + thick, y2]].forEach(([a, b], k) => places.set([at.x - way.z * a!, b!, at.z + way.x * a!], (n * 4 + k) * 3));
        n++; x = x2; y = y2; if (thick === wide && next() < 0.2 && y > 250) { const [bx, by] = [x, y]; limb(bx, by, 5 + Math.floor(next() * 9), next() < 0.5 ? -0.75 : 0.75, wide * 0.8); }
      }
    };
    limb(0, BASE, JOINTS * 2, 0, wide); places.fill(0, n * 12);
    this.bolt.geometry.attributes.position!.needsUpdate = true;
  }
}
