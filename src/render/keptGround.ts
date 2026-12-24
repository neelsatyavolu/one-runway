// While the camera stands still the ground's own colour comes out the same frame after frame, and working it out is the dearest thing in the
// picture. So it is worked out once into a picture as large as the screen, and read back from there until the camera moves. Light, shadows,
// waves and lamps are still done afresh, and the result is the same to the pixel.
import { type Camera, GLSL3, type IUniform, type Material, Mesh, NearestFilter, RGIntegerFormat, Scene, ShaderMaterial, type Texture, UnsignedIntType, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { HELPERS, shared } from './shared.ts';

const VERTEX = 'varying vec3 vWorld; varying vec3 vNormal; void main() { vNormal = normalize(normalMatrix * normal); vWorld = (modelMatrix * vec4(position, 1.)).xyz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; }';
/** The colour part of the shader that reads it back. */
export const kept = (grain: string): string => /* glsl */ `
  ivec2 at = ivec2(gl_FragCoord.xy); uvec2 held = texelFetch(uKept, at, 0).rg;
  if (held.y == 0u) for (int i = 0; i < 4; i++) { uvec2 beside = texelFetch(uKept, at + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), 0).rg; if (beside.y > 0u) held = beside; } // half a pixel of skyline
  vec3 root = vec3(held.x & 2047u, held.x >> 11 & 2047u, held.x >> 22) / vec3(2047., 2047., 1023.); diffuseColor.rgb = root * root;
  gGrain = vec3(float(held.y >> 1 & 2047u) / 2047. * 4.); gWater = float(held.y >> 12 & 255u) / 255.; gPave = float(held.y >> 20 & 255u) / 255.; gGloss = float(held.y >> 28) / 15. * .12;
  vec2 dx = dFdx(vWorld.xz), dy = dFdy(vWorld.xz); ${grain}`;
export const KEPT_PARS = 'uniform highp usampler2D uKept;\n';

/** Frames the camera must have stood still first. */
const STILL = 3;
export class KeptGround {
  private readonly to = new WebGLRenderTarget(1, 1, { format: RGIntegerFormat, internalFormat: 'RG32UI', type: UnsignedIntType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
  private readonly scene = new Scene(); private readonly size = new Vector2(); private seen: readonly number[] = []; private still = 0; private ready = false;
  private readonly ground: Mesh; private readonly live: Material; private readonly held: Material;
  /** `live` works the colour out; `held(texture)` makes the material that reads it back. */
  constructor(ground: Mesh, pars: string, color: string, uniforms: Record<string, IUniform>, held: (from: Texture) => Material) {
    this.ground = ground; this.live = ground.material as Material; this.held = held(this.to.texture);
    const mesh = new Mesh(ground.geometry, new ShaderMaterial({ glslVersion: GLSL3, uniforms: { ...shared, ...uniforms }, vertexShader: VERTEX, fragmentShader: `
      #include <common>
      varying vec3 vWorld; varying vec3 vNormal; layout(location = 0) out highp uvec2 held; uint whole(float v, float top) { return uint(clamp(v, 0., 1.) * top + .5); } ${HELPERS} ${pars}
      void main() { vec4 diffuseColor = vec4(0.); {${color}}
        vec3 root = sqrt(clamp(diffuseColor.rgb, 0., 1.)); held.x = whole(root.r, 2047.) | whole(root.g, 2047.) << 11 | whole(root.b, 1023.) << 22; // finest where it is dark
        held.y = 1u | whole(dot(gGrain, vec3(.33)) / 3.96, 2047.) << 1 | whole(gWater, 255.) << 12 | whole(gPave, 255.) << 20 | whole(gGloss / .12, 15.) << 28; }` }));
    mesh.frustumCulled = false; this.scene.add(mesh);
  }
  /** Makes the shader ready beside the game, which does without until then. */
  prepare(r: WebGLRenderer, scene: Scene, camera: Camera, into: WebGLRenderTarget | null): void {
    r.setRenderTarget(this.to); const one = r.compileAsync(this.scene, camera); r.setRenderTarget(into);
    this.ground.material = this.held; const two = r.compileAsync(this.ground, camera, scene); r.setRenderTarget(null); this.ground.material = this.live;
    void Promise.all([one, two]).then(() => { this.ready = true; });
  }
  /** The ground itself has changed: it is worked out again. */
  forget(): void { this.seen = []; }
  /** Before each frame, once the camera is where it will be. */
  update(r: WebGLRenderer, camera: Camera): void {
    r.getDrawingBufferSize(this.size); const now = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, this.size.x, this.size.y];
    if (!this.ready || now.some((v, i) => v !== this.seen[i])) { this.seen = now; this.still = 0; this.ground.material = this.live; return; }
    if (++this.still !== STILL) return;
    this.to.setSize(this.size.x, this.size.y); r.setRenderTarget(this.to); r.render(this.scene, camera); r.setRenderTarget(null); this.ground.material = this.held;
  }
}
