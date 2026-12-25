// The finished picture: the scene is drawn in its full range of light, then corners are shaded where little sky reaches them, bright
// things glow, and one curve brings it all to the screen. Only where there is a graphics card to spare; elsewhere the scene goes straight out.
import { type Camera, DepthTexture, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, RGBFormat, RGFormat, RGBAFormat, Scene, ShaderMaterial, type Texture, UnsignedInt101111Type, Vector2, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { CURVE } from './curve.ts';

const LEVELS = 6;
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** How far away a place on the screen is, in metres along the view, and where that is before the eye. */
const PLACE = /* glsl */ `
uniform highp sampler2D uDepth; uniform vec4 uLens; uniform vec4 uRange;
float away(vec2 at) { float d = texture2D(uDepth, at).r; return abs(uRange.y) / max(1e-7, abs((uRange.z > .5 ? d : d * 2. - 1.) + uRange.x)); }
vec3 place(vec2 at, float far) { return vec3(((at * 2. - 1.) + uLens.zw) / uLens.xy * far, -far); }`;
const CORNERS = /* glsl */ `
varying vec2 vUv; uniform vec2 uTexel;${PLACE}
void main() {
  float far = away(vUv); if (far > 2600.) { gl_FragColor = vec4(1., far, 0., 1.); return; }
  vec3 p = place(vUv, far);
  // the flatter of the two neighbours on each side, so that an edge does not bend the surface
  vec2 dx = vec2(uTexel.x, 0.), dy = vec2(0., uTexel.y); float l = away(vUv - dx), r = away(vUv + dx), b = away(vUv - dy), t = away(vUv + dy);
  vec3 sx = abs(r - far) < abs(l - far) ? place(vUv + dx, r) - p : p - place(vUv - dx, l), sy = abs(t - far) < abs(b - far) ? place(vUv + dy, t) - p : p - place(vUv - dy, b);
  vec3 n = normalize(cross(sx, sy));
  float wide = clamp(far * .03, 2.2, 13.), reach = min(wide * uLens.y * .5 / far, .16), turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, dark = 0.;
  for (int i = 0; i < 11; i++) {
    float k = (float(i) + .5) / 11., a = turn + float(i) * 2.3999632; vec2 at = vUv + vec2(cos(a) * uLens.x / uLens.y, sin(a)) * reach * k; 
    vec3 v = place(at, away(at)) - p; float vv = dot(v, v), vn = dot(v, n) - .012 * wide - .0016 * far;
    float near = max(0., 1. - vv / (wide * wide)); dark += near * near * max(0., vn) / sqrt(vv + .01);
  }
  float open = 1. - min(1., dark / 11. * 3.6); gl_FragColor = vec4(mix(open, 1., smoothstep(900., 2600., far)), far, 0., 1.);
}`;
const SOFTEN = /* glsl */ `
varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep;
void main() {
  vec2 mid = texture2D(uFrom, vUv).rg; float sum = mid.x * 2., all = 2.;
  for (int i = -3; i <= 3; i++) if (i != 0) { vec2 q = texture2D(uFrom, vUv + uStep * float(i)).rg; float w = max(0., 1. - abs(q.y - mid.y) / (.03 * mid.y + .4)) * (1. - abs(float(i)) * .2); sum += q.x * w; all += w; }
  gl_FragColor = vec4(sum / all, mid.y, 0., 1.);
}`;
const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uTexel; uniform float uFirst; uniform float uOver;
vec3 at(float x, float y) { return min(texture2D(uFrom, vUv + vec2(x, y) * uTexel).rgb, vec3(60.)); }
vec3 over(vec3 c) { float l = max(c.r, max(c.g, c.b)), k = max(0., l - uOver); return c * k / max(l, 1e-4) / (1. + k * .06); }
void main() {
  vec3 c;
  if (uFirst > .5) { // the strongest single pixels are held down, or a far lamp would flicker
    vec3 a = at(-1., -1.), b = at(1., -1.), d = at(-1., 1.), e = at(1., 1.); vec4 w = 1. / (1. + vec4(max(a.r, a.g), max(b.r, b.g), max(d.r, d.g), max(e.r, e.g)));
    c = over((a * w.x + b * w.y + d * w.z + e * w.w) / (w.x + w.y + w.z + w.w));
  } else c = at(0., 0.) * .25 + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .125 + (at(-2., 0.) + at(2., 0.) + at(0., -2.) + at(0., 2.)) * .0625;
  gl_FragColor = vec4(max(c, 0.), 1.);
}`;
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D uFrom; uniform sampler2D uSame; uniform vec2 uTexel; uniform float uWide;
void main() {
  vec3 c = texture2D(uFrom, vUv).rgb * .25; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5707963; vec2 d = vec2(cos(a), sin(a)); c += texture2D(uFrom, vUv + d * uTexel).rgb * .125 + texture2D(uFrom, vUv + vec2(d.x - d.y, d.x + d.y) * uTexel).rgb * .0625; }
  gl_FragColor = vec4(texture2D(uSame, vUv).rgb + c * uWide, 1.);
}`;
const LAST = /* glsl */ `
varying vec2 vUv; uniform sampler2D uScene; uniform sampler2D uOpen; uniform sampler2D uGlow; uniform float uExposure; uniform vec2 uHow; uniform float uCorner;
${CURVE}
void main() {
  vec3 c = max(texture2D(uScene, vUv).rgb, 0.);
  if (uCorner > 0.) { float o = texture2D(uOpen, vUv).r; o = mix(1., o, uCorner); c *= mix(vec3(o), vec3(1.), .12 * vec3(.6, .8, 1.4) * (1. - o)); } // what light there is in a corner has come off other things
  c += texture2D(uGlow, vUv).rgb * uHow.x;
  vec2 q = vUv - .5; c *= 1. - uHow.y * dot(q, q);
  c = finished(c * uExposure);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(.41666)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;

const blank = (type: typeof HalfFloatType, format: typeof RGBAFormat | typeof RGFormat = RGBAFormat, near = false) => new WebGLRenderTarget(1, 1, { type, format, depthBuffer: false, generateMipmaps: false, minFilter: near ? NearestFilter : LinearFilter, magFilter: near ? NearestFilter : LinearFilter });
/** For the glow, half the bytes do. */
const glow = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { type: UnsignedInt101111Type, format: RGBFormat, internalFormat: 'R11F_G11F_B10F', depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter });
const pass = (fragmentShader: string, uniforms: Record<string, unknown>) => new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false });

export class Finish {
  /** What the scene is drawn into: every shader of the scene is made for it. */
  readonly scene: WebGLRenderTarget;
  private readonly open = [blank(HalfFloatType, RGFormat), blank(HalfFloatType, RGFormat)] as const;
  private readonly down = Array.from({ length: LEVELS }, glow); private readonly up = Array.from({ length: LEVELS - 1 }, glow);
  private readonly corners: ShaderMaterial; private readonly soften = pass(SOFTEN, { uFrom: null, uStep: new Vector2() });
  private readonly smaller = pass(DOWN, { uFrom: null, uTexel: new Vector2(), uFirst: 0, uOver: 1 }); private readonly larger = pass(UP, { uFrom: null, uSame: null, uTexel: new Vector2(), uWide: 1 });
  private readonly last: ShaderMaterial; private readonly sheet = new Mesh(new PlaneGeometry(2, 2)); private readonly stage = new Scene(); private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size = new Vector2();

  constructor(reversed: boolean) {
    const depthTexture = new DepthTexture(1, 1, FloatType); depthTexture.minFilter = depthTexture.magFilter = NearestFilter;
    this.scene = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, generateMipmaps: false, depthTexture });
    this.corners = pass(CORNERS, { uDepth: depthTexture, uLens: new Vector4(), uRange: new Vector4(0, 0, reversed ? 1 : 0, 0), uTexel: new Vector2() });
    this.last = pass(LAST, { uScene: this.scene.texture, uOpen: this.open[0].texture, uGlow: this.up[0]!.texture, uExposure: 1, uHow: new Vector2(), uCorner: 1 });
    this.sheet.frustumCulled = false; this.stage.add(this.sheet); this.stage.matrixWorldAutoUpdate = false;
  }
  private fit(r: WebGLRenderer): void {
    r.getDrawingBufferSize(this.size); const { x, y } = this.size, samples = r.getPixelRatio() > 1.4 ? 2 : 4; if (this.scene.width === x && this.scene.height === y && this.scene.samples === samples) return;
    // most of what a frame costs is this picture going in and out of memory, sample by sample; on a sharp screen two of them to a pixel look like four
    if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); } this.scene.setSize(x, y); const half = (k: number): [number, number] => [Math.max(1, Math.ceil(x / 2 ** k)), Math.max(1, Math.ceil(y / 2 ** k))];
    for (const t of this.open) t.setSize(...half(1)); this.down.forEach((t, i) => t.setSize(...half(i + 1))); this.up.forEach((t, i) => t.setSize(...half(i + 1)));
  }
  private run(r: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null): void { this.sheet.material = m; r.setRenderTarget(to); r.render(this.stage, this.eye); }
  /** The scene goes in here; `end` puts it on the screen. */
  begin(r: WebGLRenderer): void { this.fit(r); r.setRenderTarget(this.scene); }
  /** `corner`, `glow`: how strong; `over`: the brightness from which things glow; `rim`: how much the picture's corners darken; `flash`: how much brighter for a moment. */
  end(r: WebGLRenderer, c: PerspectiveCamera, how: { corner: number; glow: number; over: number; rim: number; flash: number }): void {
    const auto = r.shadowMap.needsUpdate, u = this.corners.uniforms, p = c.projectionMatrix.elements, set = (m: ShaderMaterial, from: Texture, w: number, h: number) => { m.uniforms.uFrom!.value = from; (m.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h); };
    r.shadowMap.needsUpdate = false;
    if (how.corner > 0) {
      const [a, b] = this.open; (u.uLens!.value as Vector4).set(p[0]!, p[5]!, p[8]!, p[9]!); const q = u.uRange!.value as Vector4; q.x = p[10]!; q.y = p[14]!; (u.uTexel!.value as Vector2).set(1 / a.width, 1 / a.height);
      this.run(r, this.corners, a); const s = this.soften.uniforms; s.uFrom!.value = a.texture; (s.uStep!.value as Vector2).set(1 / a.width, 0); this.run(r, this.soften, b); s.uFrom!.value = b.texture; (s.uStep!.value as Vector2).set(0, 1 / a.height); this.run(r, this.soften, a);
    }
    this.smaller.uniforms.uOver!.value = how.over / r.toneMappingExposure;
    let from: WebGLRenderTarget = this.scene;
    this.down.forEach((to, i) => { this.smaller.uniforms.uFirst!.value = i ? 0 : 1; set(this.smaller, from.texture, from.width, from.height); this.run(r, this.smaller, to); from = to; });
    for (let i = LEVELS - 2; i >= 0; i--) { this.larger.uniforms.uSame!.value = this.down[i]!.texture; set(this.larger, from.texture, from.width, from.height); this.run(r, this.larger, this.up[i]!); from = this.up[i]!; }
    const l = this.last.uniforms; l.uExposure!.value = r.toneMappingExposure * (1 + how.flash); (l.uHow!.value as Vector2).set(how.glow / LEVELS, how.rim); l.uCorner!.value = how.corner; this.run(r, this.last, null);
    r.shadowMap.needsUpdate = auto;
  }
  /** Every shader of its own, made ready before the first frame. */
  async prepare(r: WebGLRenderer, camera: Camera): Promise<void> {
    for (const [m, to] of [[this.corners, this.open[0]], [this.soften, this.open[0]], [this.smaller, this.down[0]!], [this.larger, this.up[0]!], [this.last, null]] as const) { this.sheet.material = m; r.setRenderTarget(to); await r.compileAsync(this.stage, camera); }
    r.setRenderTarget(null);
  }
  dispose(): void { for (const t of [this.scene, ...this.open, ...this.down, ...this.up]) t.dispose(); }
}
