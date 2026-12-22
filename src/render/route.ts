// The taxi route under the pointer: a wide soft band with chevrons running the way the plane will go.
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial, DoubleSide } from 'three';
import { Path, type P2 } from '../sim/geom.ts';
import { shared } from './shared.ts';

const material = (alpha: number, chevrons: boolean) => new ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, uniforms: { uTime: shared.uTime, uColour: { value: new Color('#f2b84b') }, uAlpha: { value: alpha }, uChevrons: { value: chevrons ? 1 : 0 } },
  vertexShader: 'attribute vec2 along; varying vec2 vA; void main(){ vA = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 uColour; uniform float uAlpha, uTime, uChevrons; varying vec2 vA;
    void main() { float e = 1. - smoothstep(.82, 1., abs(vA.y)); float c = fract((vA.x - uTime * 16.) / 34. + abs(vA.y) * .16);
      float w = fwidth(vA.x) / 34.; float ch = smoothstep(.0, .02 + w, c) * (1. - smoothstep(.17, .19 + w, c)) * (1. - smoothstep(.4, .8, w)) * step(abs(vA.y), .72);
      gl_FragColor = vec4(mix(uColour, vec3(.09, .14, .135), ch * uChevrons * .9), e * uAlpha); #include <colorspace_fragment>
    }`.replace(' #include', '\n#include'),
});
function band(points: readonly P2[], half: number): BufferGeometry {
  const path = new Path(points, 26), n = Math.max(2, Math.ceil(path.length / 4)), p = new Float32Array(n * 6), a = new Float32Array(n * 4), ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * path.length, q = path.at(s), nx = -Math.sin(q.h) * half, nz = Math.cos(q.h) * half;
    p.set([q.x + nx, 0.5, q.z + nz, q.x - nx, 0.5, q.z - nz], i * 6); a.set([s, 1, s, -1], i * 4);
    if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('along', new BufferAttribute(a, 2)); g.setIndex(ix); return g;
}
export class RouteLines {
  readonly group = new Group(); private key = ''; private readonly bright = material(0.86, true); private readonly faint = material(0.34, false);
  set(on: readonly P2[] | null, others: readonly (readonly P2[])[], far: number): void {
    const size = Math.min(16, Math.max(4.5, far / 190)), brief = (r: readonly P2[]) => `${r.length}:${r[0]}:${r.at(-1)}:${r.length > 2 ? r[r.length >> 1] : ''}`;
    const key = `${on ? brief(on) : ''}|${others.map(brief).join(';')}|${Math.round(size * 2)}`;
    if (key === this.key) return; this.key = key;
    for (const m of this.group.children as Mesh[]) m.geometry.dispose();
    this.group.clear();
    const add = (r: readonly P2[], w: number, m: ShaderMaterial, order: number) => { if (r.length < 2) return; const q = new Mesh(band(r, w), m); q.renderOrder = order; q.frustumCulled = false; this.group.add(q); };
    others.forEach((r) => add(r, size * 0.38, this.faint, 5)); if (on) add(on, size, this.bright, 6);
  }
}
