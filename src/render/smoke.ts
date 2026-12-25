// Puffs: tyre smoke at touchdown, spray off a wet runway, and black smoke when two planes meet.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, NormalBlending, Points, type Scene, ShaderMaterial } from 'three';
import type { Plane } from '../sim/plane.ts';
import type { World } from '../sim/world.ts';
import { shared } from './shared.ts';

const MOST = 420;
/** Slower than this, in metres a second, wheels only roll through the water. A fast one leaves a puff every so many metres. */
const THROWS = 24, EVERY = 2.2;
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; dark: number; alpha: number }

export class Smoke {
  private puffs: Puff[] = []; private readonly touched = new Map<string, number>(); private readonly gone = new Map<string, number>(); private readonly geometry = new BufferGeometry();
  private readonly at = new BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage); private readonly look = new BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
  private readonly uPixels = { value: 1000 };
  constructor(scene: Scene) {
    this.geometry.setAttribute('position', this.at); this.geometry.setAttribute('look', this.look);
    const p = new Points(this.geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uPixels: this.uPixels, uNoise: shared.uNoise, uDark: shared.uDark },
      vertexShader: 'attribute vec3 look; uniform float uPixels; varying vec2 vL; varying float vSeed; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * v; gl_PointSize = min(look.x * uPixels / max(1., -v.z), 700.); vL = look.yz; vSeed = fract(position.y * 3.7 + look.x); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uDark; varying vec2 vL; varying float vSeed; void main(){ vec2 p = gl_PointCoord - .5; float r = length(p) * 2.; float n = texture2D(uNoise, gl_PointCoord * .35 + vSeed).b;
        float a = (1. - smoothstep(.1, 1., r + (n - .5) * .7)) * vL.x; vec3 c = mix(vec3(.62,.63,.65), vec3(.035), vL.y) * mix(1., .13, uDark); gl_FragColor = vec4(c * (.8 + .4 * n), a);
        #include <colorspace_fragment>
      }`,
    }));
    p.frustumCulled = false; p.renderOrder = 15; scene.add(p);
  }
  private puff(x: number, y: number, z: number, vx: number, vz: number, size: number, dark = 0, alpha = 0.5, life = 2.4): void {
    const r = () => Math.random() - 0.5;
    if (this.puffs.length >= MOST) this.puffs.shift();
    this.puffs.push({ x: x + r() * size * 0.5, y, z: z + r() * size * 0.5, vx: vx + r() * 3, vy: dark ? 3 + Math.random() * 3 : 0.5 + Math.random(), vz: vz + r() * 3, age: 0, life: life * (0.7 + Math.random() * 0.6), size, grow: dark ? 5 : 4.2, dark, alpha });
  }
  /** Water thrown up behind the main wheels over the `far` metres just rolled. */
  private spray(p: Plane, far: number, much: number): void {
    const c = Math.cos(p.h), s = Math.sin(p.h), gap = p.type.span * 0.09; let left = (this.gone.get(p.id) ?? 0) + far;
    for (; left > EVERY; left -= EVERY) for (const side of [-gap, gap]) { const lag = p.type.wheelbase - 1 + left + Math.random() * 2; this.puff(p.x - c * lag - s * side, 0.4, p.z - s * lag + c * side, c * p.v * 0.42, s * p.v * 0.42, 1 + p.type.span * 0.03, 0, 0.17 * much, 1.9); }
    this.gone.set(p.id, left);
  }
  private last = 0;
  update(world: World, dt: number, pixels: number): void {
    this.uPixels.value = pixels;
    if (world.time < this.last - 0.05) this.clear(); // a replay was wound back
    const ran = Math.min(0.5, Math.max(0, world.time - this.last)); this.last = world.time; // stands still with the clock, whatever the time on the wall
    for (const p of world.planes) if (world.wet > 0.2 && p.v > THROWS && p.alt < 0.3 && (p.phase === 'roll' || p.phase === 'rollout' || p.phase === 'flare')) this.spray(p, p.v * ran, Math.min(1, world.wet) * Math.min(1, (p.v - THROWS) / 22));
    for (const p of world.planes) {
      if (p.touchdown === null || this.touched.get(p.id) === p.touchdown) continue;
      this.touched.set(p.id, p.touchdown); if (world.time - p.touchdown > 0.4) continue;
      const c = Math.cos(p.h), s = Math.sin(p.h), back = p.type.wheelbase, gap = p.type.span * 0.085;
      for (let i = 0; i < 26; i++) { const side = i % 2 ? gap : -gap, lag = back + i * 0.8; this.puff(p.x - c * lag - s * side, 0.5, p.z - s * lag + c * side, c * p.v * 0.16, s * p.v * 0.16, 1.6 + p.type.span * 0.02, 0, 0.42 * (1 - 0.75 * Math.min(1, world.wet))); }
    }
    if (world.crash && dt > 0 && Math.random() < 0.7) { const p = world.plane(world.crash.planes[0]!); if (p) this.puff(p.x - Math.cos(p.h) * 12, 2, p.z - Math.sin(p.h) * 12, 2, 1, 7, 1, 0.7, 7); }
    this.puffs = this.puffs.filter((q) => q.age < q.life);
    this.puffs.forEach((q, i) => {
      q.age += dt; const drag = Math.exp(-dt * 1.3); q.vx *= drag; q.vz *= drag; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const t = q.age / q.life; this.at.setXYZ(i, q.x, q.y + q.size * 0.3, q.z); this.look.setXYZ(i, q.size + q.grow * q.age, q.alpha * (1 - t) * (1 - t) * Math.min(1, q.age * 12), q.dark);
    });
    this.geometry.setDrawRange(0, this.puffs.length); this.at.needsUpdate = this.look.needsUpdate = true;
  }
  clear(): void { this.puffs = []; this.touched.clear(); this.gone.clear(); }
}
