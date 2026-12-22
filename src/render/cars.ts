// Traffic on the real roads around the airport. Each car keeps to one lane of one road and starts again at its end.
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial } from 'three';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

export interface Road { p: number[]; n: number; one: boolean; v: number }
interface Lane { xs: Float32Array; ys: Float32Array; zs: Float32Array; ss: Float32Array; length: number; v: number }
interface Car { lane: Lane; s: number; v: number; i: number; y: number }
const PAINT = [0xd8dadb, 0x9ea2a6, 0x2a2c2f, 0x16181a, 0x7d1414, 0x1c3557, 0xb9bcc0, 0xf0f0ee];

function lanes(roads: readonly Road[], height: (x: number, z: number) => number): Lane[] {
  const out: Lane[] = [];
  for (const r of roads) for (const way of r.one ? [1] : [1, -1]) for (let k = 0; k < r.n; k++) {
    // steps of about 14 m, so a road follows the hills between its mapped corners
    const pts: [number, number, number][] = [];
    for (let i = 0; i + 5 < r.p.length; i += 3) { const [a, b, c, d, e, f] = r.p.slice(i, i + 6) as [number, number, number, number, number, number], n = Math.max(1, Math.ceil(Math.hypot(d - a, e - b) / 14)); for (let j = 0; j < n; j++) { const t = j / n; pts.push([a + (d - a) * t, b + (e - b) * t, c + (f - c) * t]); } }
    if (way < 0) pts.reverse();
    // keep right: one-way roads spread about their middle
    const off = (r.one ? k - (r.n - 1) / 2 : k + 0.5) * 3.5, n = pts.length; if (n < 3) continue;
    const l: Lane = { xs: new Float32Array(n), ys: new Float32Array(n), zs: new Float32Array(n), ss: new Float32Array(n), length: 0, v: r.v };
    pts.forEach(([x, z, up], i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; l.xs[i] = x - ((b[1] - a[1]) / L) * off; l.zs[i] = z + ((b[0] - a[0]) / L) * off; l.ys[i] = Math.max(height(x, z), -3.4) + up; if (i) l.ss[i] = l.ss[i - 1]! + Math.hypot(l.xs[i]! - l.xs[i - 1]!, l.zs[i]! - l.zs[i - 1]!); });
    l.length = l.ss[n - 1]!; out.push(l);
  }
  return out;
}
/** The stretches laid since the picture was taken: asphalt with edge and lane lines, just above the ground. */
export function newRoads(roads: readonly Road[], inside: (x: number, z: number) => boolean): Mesh {
  const p: number[] = [], uv: number[] = [], size: number[] = [], ix: number[] = [];
  for (const r of roads) {
    const half = r.one ? r.n * 1.75 + 0.8 : r.n * 3.5 + 0.8; let s = 0;
    for (let i = 0; i + 5 < r.p.length; i += 3) {
      const [a, b, , c, d] = r.p.slice(i, i + 6) as [number, number, number, number, number, number], L = Math.hypot(c - a, d - b); if (L < 0.1) continue;
      const steps = Math.max(1, Math.ceil(L / 12)), dx = (c - a) / L, dz = (d - b) / L;
      for (let k = 0; k < steps; k++) { const u = (k / steps) * L, v = ((k + 1) / steps) * L; if (!inside(a + dx * (u + v) / 2, b + dz * (u + v) / 2)) continue;
        const at = p.length / 3; for (const [q, side] of [[u - 0.6, -1], [u - 0.6, 1], [v + 0.6, 1], [v + 0.6, -1]] as const) { p.push(a + dx * q - dz * half * side, 0.03, b + dz * q + dx * half * side); uv.push(s + q, side * half); size.push(half); }
        ix.push(at, at + 1, at + 2, at, at + 2, at + 3); }
      s += L;
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('halfW', new Float32BufferAttribute(size, 1));
  g.setAttribute('normal', new Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = patch(new MeshStandardMaterial({ roughness: 0.9, side: 2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), {
    key: 'roads', vertexPars: 'attribute float halfW; varying float vHalf;', vertex: 'vHalf = halfW;', pars: 'varying float vHalf;',
    color: `float n = texture2D(uNoise, vWorld.xz / 5.).r; diffuseColor.rgb = vec3(.052, .053, .056) * (.8 + .4 * n); float e = vHalf - .8 - abs(vSurf.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5), line(e, .09) + stripe(vSurf.y + vHalf - .8 - .07, 3.5, 0., .14) * step(.6, e) * stripe(vSurf.x, 12., 0., 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .33, .3), step(e, -.45));`,
  });
  const mesh = new Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
export class Cars {
  readonly mesh: InstancedMesh; private readonly cars: Car[] = [];
  constructor(roads: readonly Road[], height: (x: number, z: number) => number, share: number) {
    const all = lanes(roads, height); let seed = 5; const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const lane of all) for (let s = next() * 90; s < lane.length; s += (40 + next() * 150) / share * (lane.v > 20 ? 1 : 1.25)) this.cars.push({ lane, s, v: lane.v * (0.88 + next() * 0.24), i: 0, y: 0 });
    const b = new Builder(), white: RGB = [1, 1, 1]; b.tag = 0.6; b.box(0, 0.35, 0, 4.5, 0.75, 1.8, white); b.tag = 0.2; b.box(-0.2, 1.05, 0, 2.5, 0.55, 1.6, [0.05, 0.06, 0.07]); b.tag = 0.6; b.box(-0.2, 1.55, 0, 2, 0.08, 1.5, white);
    b.tag = 0.9; b.box(2.26, 0.6, 0, 0.06, 0.22, 1.7, [0.9, 0.9, 0.85]); b.tag = 0.8; b.box(-2.26, 0.65, 0, 0.06, 0.2, 1.7, [0.4, 0.02, 0.02]);
    const material = patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 }), { key: 'cars', emissive: 'float k = vColor.a; if (k > .85) totalEmissiveRadiance += vec3(5., 4.6, 3.8) * uDark; else if (k > .75) totalEmissiveRadiance += vec3(2.4, .05, .03) * uDark;' });
    this.mesh = new InstancedMesh(b.build(), material, this.cars.length); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false;
    const c = new Color(); this.cars.forEach((_, i) => this.mesh.setColorAt(i, c.setHex(PAINT[Math.floor(next() * PAINT.length)]!)));
  }
  get count(): number { return this.cars.length; }
  update(dt: number): void {
    const a = this.mesh.instanceMatrix.array as Float32Array;
    this.cars.forEach((c, k) => {
      const l = c.lane; c.s += c.v * dt; if (c.s >= l.length) { c.s %= l.length; c.i = 0; }
      while (c.i < l.ss.length - 2 && l.ss[c.i + 1]! < c.s) c.i++;
      const i = c.i, d = l.ss[i + 1]! - l.ss[i]! || 1, t = (c.s - l.ss[i]!) / d, dx = (l.xs[i + 1]! - l.xs[i]!) / d, dy = (l.ys[i + 1]! - l.ys[i]!) / d, dz = (l.zs[i + 1]! - l.zs[i]!) / d;
      // columns: ahead, up, right
      a.set([dx, dy, dz, 0, 0, 1, 0, 0, -dz, 0, dx, 0, l.xs[i]! + dx * d * t, l.ys[i]! + dy * d * t, l.zs[i]! + dz * d * t, 1], k * 16);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
