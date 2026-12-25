// Falling rain: streaks in a box of air that goes along with the camera, slanted by the wind. After Flightline's.
import { BufferAttribute, BufferGeometry, Color, LineSegments, type Scene, ShaderMaterial, Vector2 } from 'three';
import { shared } from './shared.ts';

const VERTEX = /* glsl */ `
attribute vec4 seed; attribute float tail; // where in the box, from 0 to 1, and when its turn comes to be seen
uniform float uTime, uAmount, uThin; uniform vec2 uWind; varying float vSeen;
void main() {
  vec3 box = vec3(90., 56., 90.), fall = vec3(uWind.x * .75, -9. - seed.w * 2., uWind.y * .75);
  vec3 p = mod(seed.xyz * box + fall * uTime - cameraPosition + box * .5, box) - box * .5 + cameraPosition - fall * .05 * tail;
  float away = distance(p, cameraPosition);
  vSeen = smoothstep(4., 8., away) * (1. - smoothstep(20., 45., away)) * (1. - tail * .85) * uThin * step(.2, p.y); // none inside the tower's cab, which is this wide
  gl_Position = seed.w < uAmount ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.);
}`;
const FRAGMENT = 'uniform vec3 uColour; varying float vSeen; void main() { gl_FragColor = vec4(uColour, vSeen * .62); }';

export class Rain {
  private readonly streaks: LineSegments; private readonly u = { uTime: shared.uTime, uAmount: { value: 0 }, uThin: { value: 1 }, uWind: { value: new Vector2() }, uColour: { value: new Color() } };
  constructor(scene: Scene, drops: number) {
    let n = 12345; const next = () => (n = (Math.imul(n, 1103515245) + 12345) >>> 0) / 4294967296, g = new BufferGeometry(), seed = new Float32Array(drops * 8);
    for (let i = 0; i < drops; i++) { const one = [next(), next(), next(), next()]; seed.set(one, i * 8); seed.set(one, i * 8 + 4); }
    g.setAttribute('position', new BufferAttribute(new Float32Array(drops * 6), 3)); g.setAttribute('seed', new BufferAttribute(seed, 4)); g.setAttribute('tail', new BufferAttribute(Float32Array.from({ length: drops * 2 }, (_, i) => i % 2), 1));
    this.streaks = new LineSegments(g, new ShaderMaterial({ uniforms: this.u, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
    this.streaks.frustumCulled = false; this.streaks.renderOrder = 25; this.streaks.visible = false; scene.add(this.streaks);
  }
  /** `wind`: metres a second along x and z; `colour`: the light on the drops; `ratio`: a streak is a drawn pixel wide, so on a coarse picture it is wider, and fainter. */
  update(rain: number, wind: readonly [number, number], colour: Color, ratio: number): void {
    if (!(this.streaks.visible = rain > 0.03)) return;
    this.u.uAmount.value = Math.min(1, 0.15 + rain); this.u.uWind.value.set(...wind); this.u.uColour.value.copy(colour).multiplyScalar(1.35); this.u.uThin.value = Math.min(1, ratio);
  }
}
