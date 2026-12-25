// While the camera stands still, everything that never moves (buildings, roads, trees, the city) comes out the same frame
// after frame. So it is drawn once into a picture with its distances, and that picture stands in for it, until the camera moves.
// Its shadows are kept the same way: a map of what stands is laid down first, and only what moves is drawn over it.
// The ground is not part of it, for the water on it moves (keptGround.ts), and neither is paint on the ground, which needs the ground under it.
import { AlwaysDepth, type Camera, CustomBlending, DepthTexture, type DirectionalLight, FloatType, HalfFloatType, type Light, Mesh, NearestFilter, NoBlending, type Object3D, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, UnsignedByteType, UnsignedIntType, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';

const MOVES = 0, STANDS = 1, PICTURE = 2; // layers
/** Frames the camera must have stood still first. */
const STILL = 8;
/** Can it be in the picture? Not if anything of it is see-through. */
export const solid = (o: Object3D): boolean => { let yes = true; o.traverse((m) => { const all = (m as Mesh).material; for (const k of Array.isArray(all) ? all : all ? [all] : []) if (k.transparent) yes = false; }); return yes; };

export class KeptScene {
  private readonly to: WebGLRenderTarget; private readonly via: WebGLRenderTarget | null; private readonly stage = new Scene(); private readonly shade: KeptShade; private readonly size = new Vector2();
  private seen: readonly number[] = []; private still = 0; private drawn = -Infinity;
  /** `via`: what the scene is drawn into before its finish. The picture is drawn there too, and copied; without a finish it is drawn as the screen would show it. */
  constructor(r: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, stands: readonly Object3D[], via: WebGLRenderTarget | null) {
    this.via = via; this.shade = new KeptShade(r);
    const t = (this.to = new WebGLRenderTarget(1, 1, { samples: via ? 0 : 4, type: via ? HalfFloatType : UnsignedByteType, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter })); t.depthTexture = new DepthTexture(1, 1, via ? FloatType : UnsignedIntType);
    // the same shaders as for the screen, with the same curve and colours at their end
    if (!via) { t.texture.colorSpace = SRGBColorSpace; t.texture.internalFormat = 'RGBA8'; Object.assign(t, { isXRRenderTarget: true }); }
    else { const copy = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ toneMapped: false, blending: NoBlending, uniforms: { uColour: { value: via.texture }, uFar: { value: via.depthTexture } }, depthFunc: AlwaysDepth, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform highp sampler2D uColour; uniform highp sampler2D uFar; void main() { ivec2 at = ivec2(gl_FragCoord.xy); gl_FragColor = texelFetch(uColour, at, 0); gl_FragDepth = texelFetch(uFar, at, 0).r; }' })); copy.frustumCulled = false; copy.layers.enableAll(); this.stage.add(copy); }
    for (const o of stands) o.traverse((m) => { if (!m.userData.live) m.layers.set(STANDS); }); // what is live is drawn every frame all the same
    scene.traverse((o) => { if ((o as Light).isLight) o.layers.enableAll(); });
    // where something thin covers little of a pixel, it leaves no distance behind: a lamp far off behind it would go out
    for (const thin of [false, true]) { const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthWrite: !thin,
      transparent: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uColour: { value: t.texture }, uFar: { value: t.depthTexture } }, // it comes with its edges already mixed
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform highp sampler2D uColour; uniform highp sampler2D uFar;
        void main() { ivec2 at = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(uColour, at, 0); if (c.a < ${thin ? '.004 || c.a >= .4' : '.4'}) discard; float far = texelFetch(uFar, at, 0).r;
          if (c.a < .996) for (int i = 0; i < 4; i++) far = ${r.state.buffers.depth.getReversed() ? 'max' : 'min'}(far, texelFetch(uFar, at + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), 0).r); // along an edge, that of the nearer thing
          gl_FragColor = c; gl_FragDepth = far; }`,
    }));
    quad.frustumCulled = false; quad.renderOrder = -1; quad.layers.set(PICTURE); scene.add(quad); } this.whole(camera);
  }
  private whole(camera: PerspectiveCamera): void { camera.layers.set(MOVES); camera.layers.enable(STANDS); }
  /** Something that stands has changed. */
  forget(): void { this.drawn = -Infinity; this.shade.forget(); }
  /** Before each frame: makes the picture when it is time, and sets the camera to see it in place of what it shows. `age`: seconds after which it is drawn again, for shadows and light move on. */
  update(r: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, dt: number, age: number): void {
    r.getDrawingBufferSize(this.size); const now = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, this.size.x, this.size.y]; this.whole(camera);
    if (now.some((v, i) => v !== this.seen[i])) { this.seen = now; this.still = 0; this.drawn = -Infinity; this.shade.still = false; return; }
    this.drawn += dt; if (++this.still < STILL) return; this.shade.still = true;
    if (!(this.drawn >= 0 && this.drawn < age)) {
      const clear = r.getClearAlpha(), due = r.shadowMap.needsUpdate, into = this.via ?? this.to; r.shadowMap.needsUpdate = false; this.to.setSize(this.size.x, this.size.y); camera.layers.set(STANDS);
      r.setClearAlpha(0); r.setRenderTarget(into); r.render(scene, camera); if (this.via) { r.setRenderTarget(this.to); r.render(this.stage, camera); } r.setRenderTarget(null); r.setClearAlpha(clear); r.shadowMap.needsUpdate = due; this.drawn = 0;
    }
    camera.layers.set(MOVES); camera.layers.enable(PICTURE);
  }
  /** What it needs on the graphics card, made ready before the first frame. */
  async prepare(r: WebGLRenderer, camera: Camera): Promise<void> { if (!this.via) return; r.setRenderTarget(this.to); await r.compileAsync(this.stage, camera); r.setRenderTarget(null); }
  dispose(): void { this.to.dispose(); this.shade.dispose(); }
}

/** The shadows of what stands, while neither the camera nor the sun moves. It works round three's own drawing of the shadow map, which it splits in two. */
class KeptShade {
  still = false;
  private kept: WebGLRenderTarget | null = null; private seen = ''; private readonly r: WebGLRenderer;
  constructor(r: WebGLRenderer) {
    this.r = r; const m = r.shadowMap, whole = m.render.bind(m), all = 1 << MOVES | 1 << STANDS;
    m.render = (lights, scene, camera) => {
      if (!m.enabled || (!m.autoUpdate && !m.needsUpdate) || !lights.length) return;
      const mask = camera.layers.mask, light = lights[0] as DirectionalLight, map = light.shadow.map as WebGLRenderTarget | null; camera.layers.mask = all;
      if (!this.still || !map) { whole(lights, scene, camera); camera.layers.mask = mask; return; }
      const now = light.shadow.camera.projectionMatrix.elements.join();
      if (now !== this.seen || !this.kept) { this.kept ??= map.clone() as WebGLRenderTarget; camera.layers.mask = 1 << STANDS; whole(lights, scene, camera); this.copy(map, this.kept); this.seen = now; }
      else this.copy(this.kept, map);
      const clear = r.clear; r.clear = () => {}; m.needsUpdate = true; camera.layers.mask = 1 << MOVES; whole(lights, scene, camera); r.clear = clear; camera.layers.mask = mask;
    };
  }
  forget(): void { this.seen = ''; }
  private copy(from: WebGLRenderTarget, to: WebGLRenderTarget): void {
    const { r } = this, gl = r.getContext() as WebGL2RenderingContext, was = r.getRenderTarget(), buffer = (t: WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer; r.initRenderTarget(to);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(from)); r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(to));
    gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); r.setRenderTarget(was);
  }
  dispose(): void { this.kept?.dispose(); }
}
