// For small computers: while the camera stands still, everything that never moves (buildings, roads, trees, the city) comes out the same frame
// after frame. So it is drawn once into a picture with its distances, and that picture stands in for it, until the camera moves.
// The ground is not part of it, for the water on it moves (keptGround.ts), and neither is paint on the ground, which needs the ground under it.
import { CustomBlending, DepthTexture, type Light, Mesh, NearestFilter, type Object3D, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, PlaneGeometry, type Scene, ShaderMaterial, SRGBColorSpace, UnsignedIntType, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';

const MOVES = 0, STANDS = 1, PICTURE = 2; // layers
/** Frames the camera must have stood still first, and seconds after which the picture is drawn again, for the clouds' shadows and the sun move on. */
const STILL = 8, AGE = 2;
/** Can it be in the picture? Not if anything of it is see-through. */
export const solid = (o: Object3D): boolean => { let yes = true; o.traverse((m) => { const all = (m as Mesh).material; for (const k of Array.isArray(all) ? all : all ? [all] : []) if (k.transparent) yes = false; }); return yes; };

export class KeptScene {
  private readonly to: WebGLRenderTarget; private readonly quad: Mesh; private readonly size = new Vector2();
  private seen: readonly number[] = []; private still = 0; private drawn = -Infinity;
  constructor(scene: Scene, camera: PerspectiveCamera, stands: readonly Object3D[]) {
    const t = (this.to = new WebGLRenderTarget(1, 1, { samples: 4, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter })); t.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    // the same shaders as for the screen, with the same curve and colours at their end
    t.texture.colorSpace = SRGBColorSpace; t.texture.internalFormat = 'RGBA8'; Object.assign(t, { isXRRenderTarget: true });
    for (const o of stands) o.traverse((m) => m.layers.set(STANDS));
    scene.traverse((o) => { if ((o as Light).isLight) o.layers.enableAll(); });
    this.quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { uColour: { value: t.texture }, uFar: { value: t.depthTexture } }, // it comes with its edges already mixed
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D uColour; uniform highp sampler2D uFar;
        void main() { ivec2 at = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(uColour, at, 0); if (c.a < .004) discard; float far = texelFetch(uFar, at, 0).r;
          if (c.a < .996) for (int i = 0; i < 4; i++) far = max(far, texelFetch(uFar, at + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), 0).r); // along an edge, that of the nearer thing
          gl_FragColor = c; gl_FragDepth = far; }`,
    }));
    this.quad.frustumCulled = false; this.quad.renderOrder = -1; this.quad.layers.set(PICTURE); scene.add(this.quad); this.whole(camera);
  }
  private whole(camera: PerspectiveCamera): void { camera.layers.set(MOVES); camera.layers.enable(STANDS); }
  /** Something that stands has changed. */
  forget(): void { this.drawn = -Infinity; }
  /** Before each frame: makes the picture when it is time, and sets the camera to see it in place of what it shows. */
  update(r: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, dt: number): void {
    r.getDrawingBufferSize(this.size); const now = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, this.size.x, this.size.y]; this.whole(camera);
    if (now.some((v, i) => v !== this.seen[i])) { this.seen = now; this.still = 0; this.drawn = -Infinity; return; }
    this.drawn += dt; if (++this.still < STILL) return;
    if (!(this.drawn >= 0 && this.drawn < AGE)) {
      const clear = r.getClearAlpha(); this.to.setSize(this.size.x, this.size.y); camera.layers.set(STANDS);
      r.setClearAlpha(0); r.setRenderTarget(this.to); r.render(scene, camera); r.setRenderTarget(null); r.setClearAlpha(clear); this.drawn = 0;
    }
    camera.layers.set(MOVES); camera.layers.enable(PICTURE);
  }
  dispose(): void { this.to.dispose(); }
}
