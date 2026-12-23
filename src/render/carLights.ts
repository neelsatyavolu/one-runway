// Headlights and tail lights of the traffic: one list of cars, drawn four times, once for each corner's lamp.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Points, ShaderMaterial, Vector3 } from 'three';
import { shared } from './shared.ts';

const VERTEX = /* glsl */ `
attribute vec3 way; uniform vec3 uColour, uAt; uniform float uPixels, uRatio, uHaze; uniform vec2 uFog; varying vec3 vColour;
void main() {
  vec3 side = normalize(vec3(-way.z, 0., way.x)), p = position + way * uAt.x + side * uAt.z + vec3(0., uAt.y, 0.);
  vec3 toEye = cameraPosition - p; float away = length(toEye); toEye /= away;
  float facing = dot(toEye, way) * sign(uAt.x), beam = uAt.x > 0. ? smoothstep(.86, 1., facing) : 0.;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + toEye * min(.5, away * .1), 1.);
  float px = .34 * uPixels / max(1., away), size = clamp(px * (2.4 + 3. * beam), 1.5 + 1.6 * beam, 30.);
  float seen = smoothstep(-.05, .3, facing) * exp(-away * (uFog.x * .4 + uHaze * .5));
  gl_PointSize = seen > .01 ? size * uRatio : 0.; vColour = uColour * seen * (.35 + 1.6 * beam) * mix(.45, 1., clamp(px, 0., 1.));
}`;
const FRAGMENT = /* glsl */ `
uniform float uDark; varying vec3 vColour;
void main() {
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
  gl_FragColor = vec4(vColour * uDark * ((1. - smoothstep(.15, .6, r)) + (1. - r) * (1. - r) * .25), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class CarLights {
  readonly group = new Group(); private readonly at: BufferAttribute; private readonly way: BufferAttribute; private readonly geometry = new BufferGeometry(); private n = 0;
  private readonly pixels = { value: 1000 }; private readonly ratio = { value: 1 };
  constructor(most: number) {
    [this.at, this.way] = [0, 1].map(() => new BufferAttribute(new Float32Array(most * 3), 3).setUsage(DynamicDrawUsage)) as [BufferAttribute, BufferAttribute];
    this.geometry.setAttribute('position', this.at); this.geometry.setAttribute('way', this.way);
    for (const [x, y, colour] of [[2.3, 0.66, new Vector3(5, 4.7, 4)], [-2.3, 0.78, new Vector3(3.4, 0.16, 0.08)]] as const) for (const z of [-0.62, 0.62]) {
      const p = new Points(this.geometry, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uColour: { value: colour }, uAt: { value: new Vector3(x, y, z) }, uPixels: this.pixels, uRatio: this.ratio, uDark: shared.uDark, uFog: shared.uFog, uHaze: shared.uHaze } }));
      p.frustumCulled = false; p.renderOrder = 20; this.group.add(p);
    }
  }
  /** False by day, when there is nothing to fill in. */
  begin(pixels: number, ratio: number): boolean { this.n = 0; this.pixels.value = pixels; this.ratio.value = ratio; return (this.group.visible = shared.uDark.value > 0.05); }
  put(x: number, y: number, z: number, dx: number, dy: number, dz: number): void { const i = this.n++; this.at.setXYZ(i, x, y, z); this.way.setXYZ(i, dx, dy, dz); }
  done(): void { this.geometry.setDrawRange(0, this.n); for (const a of [this.at, this.way]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 3); a.needsUpdate = true; } }
}
