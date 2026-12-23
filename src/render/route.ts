// Taxi routes on the ground: an amber band with a dark edge and chevrons running the way the plane will go.
// The band is as wide as a taxi line close up, and never thinner on screen than a few pixels, so it can be read from anywhere.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, ShaderMaterial, Vector2 } from 'three';
import { Path, type P2 } from '../sim/geom.ts';
import { shared } from './shared.ts';

const material = (alpha: number, chevrons: boolean, metres: number, pixels: number) => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide,
  uniforms: { uTime: shared.uTime, uColour: { value: new Color('#ffc247') }, uAlpha: { value: alpha }, uChevrons: { value: chevrons ? 1 : 0 }, uLeast: { value: new Vector2(metres, pixels) }, uTall: { value: 900 }, uFrom: { value: 0 } },
  vertexShader: `attribute vec2 along; attribute vec2 side; uniform vec2 uLeast; uniform float uTall; varying vec2 vA; varying float vHalf;
    void main() {
      vec3 n = vec3(side.x, 0., side.y), ray = normalize(position - cameraPosition); float deep = (viewMatrix * vec4(position, 1.)).z * -1.;
      // seen at a slant a band looks thinner, so it is made wider
      float slant = max(.3, length(n - dot(n, ray) * ray)), pixel = 2. * max(deep, 1.) / (projectionMatrix[1][1] * uTall);
      vHalf = min(max(uLeast.x, uLeast.y * pixel / slant), 60.); vA = along;
      vec4 seen = viewMatrix * vec4(position + n * vHalf * along.y, 1.);
      // drawn a little nearer than it is: over the ground, but behind a plane or a terminal in front of it
      gl_Position = projectionMatrix * vec4(seen.xyz * .985, 1.);
    }`,
  fragmentShader: `uniform vec3 uColour; uniform float uAlpha, uTime, uChevrons, uFrom; varying vec2 vA; varying float vHalf;
    void main() {
      if (vA.x < uFrom) discard;
      float y = abs(vA.y), px = fwidth(vA.y), edge = 1. - smoothstep(1. - px * 1.5, 1., y), rim = smoothstep(.66 - px, .66 + px, y) * uChevrons;
      float period = 30. * exp2(floor(log2(max(1., vHalf / 3.5)))), c = fract((vA.x - uTime * period * .45) / period + y * .16), w = fwidth(vA.x) / period;
      float ch = smoothstep(0., .02 + w, c) * (1. - smoothstep(.19, .21 + w, c)) * (1. - smoothstep(.4, .8, w)) * step(y, .6);
      gl_FragColor = vec4(mix(uColour, vec3(.035, .06, .057), max(rim, ch * uChevrons * .85)), edge * uAlpha);
      #include <colorspace_fragment>
    }`,
});
function band(points: readonly P2[]): BufferGeometry {
  const path = new Path(points, 26), n = Math.max(2, Math.ceil(path.length / 4)), p = new Float32Array(n * 6), a = new Float32Array(n * 4), side = new Float32Array(n * 4), ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * path.length, q = path.at(s), x = -Math.sin(q.h), z = Math.cos(q.h);
    p.set([q.x, 0.5, q.z, q.x, 0.5, q.z], i * 6); a.set([s, 1, s, -1], i * 4); side.set([x, z, x, z], i * 4);
    if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('along', new BufferAttribute(a, 2)); g.setAttribute('side', new BufferAttribute(side, 2)); g.setIndex(ix); return g;
}
export class RouteLines {
  readonly group = new Group(); private key = ''; private readonly bright = material(0.95, true, 2.4, 6); private readonly faint = material(0.45, false, 1, 2);
  /** `from`: metres of the bright one already behind the plane. */
  set(on: readonly P2[] | null, others: readonly (readonly P2[])[], from: number): void {
    this.bright.uniforms.uFrom!.value = from; this.bright.uniforms.uTall!.value = this.faint.uniforms.uTall!.value = innerHeight;
    const brief = (r: readonly P2[]) => `${r.length}:${r[0]}:${r.at(-1)}:${r.length > 2 ? r[r.length >> 1] : ''}`, key = `${on ? brief(on) : ''}|${others.map(brief).join(';')}`;
    if (key === this.key) return; this.key = key;
    for (const m of this.group.children as Mesh[]) m.geometry.dispose();
    this.group.clear();
    const add = (r: readonly P2[], m: ShaderMaterial, order: number) => { if (r.length < 2) return; const q = new Mesh(band(r), m); q.renderOrder = order; q.frustumCulled = false; this.group.add(q); };
    others.forEach((r) => add(r, this.faint, 5)); if (on) add(on, this.bright, 6);
  }
}
