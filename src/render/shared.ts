// Uniforms every surface shares, and the two ways detail gets into three.js's own materials:
// procedural patterns from the world position, and lamp light at night from one map of the airfield.
import { type IUniform, type Material, type MeshStandardMaterial, type Texture, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, ShaderChunk, UnsignedByteType, Vector2, Vector4 } from 'three';

/** How many cells the coarsest octave of each channel has across the tile. */
const CELLS = [64, 4, 12, 128] as const;
/** Four octaves of tiling value noise, one per channel. */
function noise(size = 256): DataTexture {
  let seed = 9176;
  const next = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const layer = (cells: number, octaves: number) => {
    const out = new Float32Array(size * size);
    for (let o = 0, n = cells, amp = 0.5; o < octaves && n <= size; o++, n *= 2, amp *= 0.5) {
      const g = Float32Array.from({ length: n * n }, next);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, fy = (y / size) * n, ix = Math.floor(fx), iy = Math.floor(fy), s = (t: number) => t * t * (3 - 2 * t), u = s(fx - ix), v = s(fy - iy);
        const at = (i: number, j: number) => g[((j % n) * n) + (i % n)]!;
        out[y * size + x]! += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
      }
    }
    let lo = Infinity, hi = -Infinity; for (const q of out) { lo = Math.min(lo, q); hi = Math.max(hi, q); }
    return out.map((q) => (q - lo) / (hi - lo));
  };
  const parts = CELLS.map((n, i) => layer(n, [3, 6, 5, 2][i]!)), data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = parts[k]![i]! * 255;
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = NoColorSpace; t.needsUpdate = true;
  return t;
}
const NOISE = noise();
/** The slopes of two sizes of wave made from the noise's third channel: how far it falls over 0.8 m to the right and down, where the tile is 47 m wide and where it is 13 m. */
export function waves(noise: DataTexture = NOISE): DataTexture {
  const n = noise.image.width, d = noise.image.data as Uint8Array, out = new Uint16Array(n * n * 4), at = (x: number, y: number) => d[((((y % n) + n) % n) * n + (((x % n) + n) % n)) * 4 + 2]! / 255;
  const between = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) for (const wide of [47, 13]) { const s = (0.8 / wide) * n, h = at(x, y); out[i++] = DataUtils.toHalfFloat(h - between(x + s, y)); out[i++] = DataUtils.toHalfFloat(h - between(x, y + s)); }
  const t = new DataTexture(out, n, n, RGBAFormat, HalfFloatType); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** What each channel comes to on average. */
const MEAN = CELLS.map((_, k) => { const d = NOISE.image.data as Uint8Array; let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]!; return (s / (d.length / 4) / 255).toFixed(4); });
/** `noted(at, size)`: noise whose grain is `size` metres, fading to its average, and not looked up at all, where a pixel is much wider than that. */
export const THRIFT = `float gWide = 0.;
vec4 noted(vec2 at, float size) { float k = gWide / size; if (k > 7.) return vec4(${MEAN.join(', ')}); return mix(texture2D(uNoise, at), vec4(${MEAN.join(', ')}), smoothstep(3., 7., k)); }
`;
/** Rewrites plain lookups by the place on the ground, `texture2D(uNoise, p / 23.).b`, into thrifty ones. */
export const thrifty = (glsl: string): string => glsl.replace(/texture2D\(uNoise, (p(?:\.yx)?) \/ ([\d.]+)( \+ [\w.]+)?\)\.([rgba])/g, (_, at: string, wide: string, more: string | undefined, c: string) => `noted(${at} / ${wide}${more ?? ''}, ${(Number(wide) / CELLS['rgba'.indexOf(c)]!).toFixed(4)}).${c}`);
const blank = new DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;

export const shared = {
  uNoise: { value: NOISE },
  uTime: { value: 0 },
  uDark: { value: 0 }, // 0 by day .. 1 full night
  uWindows: { value: 0 }, // share of rooms lit
  uLampGain: { value: 0 },
  uLamps: { value: blank as DataTexture },
  uBeams: { value: Array.from({ length: 6 }, () => new Vector4()) }, uBeamAt: { value: Array.from({ length: 6 }, () => new Vector4()) }, // planes' lights on the ground: x, z, reach, power; then direction
  uStreets: { value: blank as DataTexture }, uStreetsR: { value: new Vector4(0, 0, 1, 1) },
  uLampRect: { value: new Vector4(0, 0, 1, 1) },
  uSkyMap: { value: null as Texture | null },
  uHaze: { value: 3e-5 }, // per metre, clear air
  uFog: { value: new Vector2(0, 60) }, // thickness per metre at the ground, height it thins over
  uFogColour: { value: new Color(0.6, 0.63, 0.68) },
  uShade: { value: new Vector4(0, 0, 0, 0) }, // the shadows of drifting cloud: how far they have come (x, z, in metres), how much of the ground they cover and how dark they are
  uWet: { value: 0 }, // how wet the rain has made what lies open to it
  uVeil: { value: 0 }, // how much of the sun's own disc the cloud hides
} satisfies Record<string, IUniform>;

export const HELPERS = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uDark;
uniform float uWindows;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/** Coverage of a stripe from..to repeating every period, fading to its mean when finer than a pixel. */
float stripe(float x, float period, float from, float to) {
  float w = max(fwidth(x), 1e-4), t = mod(x, period);
  float m = clamp((t - from) / w + .5, 0., 1.) * clamp((to - t) / w + .5, 0., 1.);
  return mix(m, (to - from) / period, smoothstep(.4, 1.4, w / (to - from)));
}
/** One line of this half width at distance d: at least a pixel wide, but paler as it thins. */
float line(float d, float hw) { float w = max(fwidth(d), 1e-4); return clamp((hw - abs(d)) / w + .5, 0., 1.) * clamp(hw * 2. / w, 0., 1.); }
float shown(float size) { return 1. - smoothstep(.2, .6, max(fwidth(vWorld.x), fwidth(vWorld.z)) / size); }
`;

export interface Patch {
  key: string; uniforms?: Record<string, IUniform>;
  vertexPars?: string; vertex?: string; pars?: string; color?: string; surface?: string; normal?: string; emissive?: string; shine?: string; lit?: string;
}
const put = (source: string, after: string, code: string) => source.replace(`#include <${after}>`, `#include <${after}>\n${code}`);

export function patch<T extends MeshStandardMaterial>(material: T, p: Patch): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, p.uniforms);
    let v = put(shader.vertexShader, 'common', `varying vec3 vWorld; varying vec3 vWorldN; varying vec2 vSurf;\n${p.vertexPars ?? ''}`);
    if (p.vertex) v = put(v, 'begin_vertex', p.vertex);
    v = put(v, 'fog_vertex', `vec4 ww = vec4(transformed, 1.); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        ww = instanceMatrix * ww; wn = mat3(instanceMatrix) * wn;
      #endif
      vWorld = (modelMatrix * ww).xyz; vWorldN = normalize(mat3(modelMatrix) * wn); vSurf = uv;`);
    shader.vertexShader = v;
    let f = put(shader.fragmentShader, 'common', `varying vec3 vWorld; varying vec3 vWorldN; varying vec2 vSurf;\n${HELPERS}\n${p.pars ?? ''}`);
    if (p.color) f = put(f, 'color_fragment', `{${p.color}}`);
    if (p.surface) f = put(f, 'metalnessmap_fragment', `{${p.surface}}`);
    if (p.normal) f = put(f, 'normal_fragment_maps', `{${p.normal}}`);
    if (p.emissive) f = put(f, 'emissivemap_fragment', `{${p.emissive}}`);
    if (p.shine) f = put(f, 'lights_physical_fragment', `{${p.shine}}`);
    if (p.lit) f = put(f, 'lights_fragment_end', `{${p.lit}}`);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => p.key;
  return lampLit(material);
}

const LAMP = /* glsl */ `
if (uLampGain > .001) {
  vec2 lampAt = (vLampAt.xz - uLampRect.xy) / uLampRect.zw;
  if (lampAt.x > 0. && lampAt.y > 0. && lampAt.x < 1. && lampAt.y < 1.) {
    vec3 pool = texture2D(uLamps, lampAt).rgb;
    float up = clamp(inverseTransformDirection(normal, viewMatrix).y, 0., 1.);
    float reach = 1. - smoothstep(9., 26., vLampAt.y); reach *= 1. - .8 * smoothstep(.6, .95, up) * smoothstep(8.5, 11., vLampAt.y); reach = max(reach, gHigh); // roofs stand above most lamps, but for a deck with posts of its own
    // the pools brighten towards their lamps, so their slope says where the light comes from
    vec3 facing = inverseTransformDirection(normal, viewMatrix); vec2 st = vec2(9.) / uLampRect.zw, side = facing.xz;
    vec2 slope = vec2(texture2D(uLamps, lampAt + vec2(st.x, 0.)).g - texture2D(uLamps, lampAt - vec2(st.x, 0.)).g, texture2D(uLamps, lampAt + vec2(0., st.y)).g - texture2D(uLamps, lampAt - vec2(0., st.y)).g);
    float lit = clamp(dot(side, slope) / (length(slope) + .06), -1., 1.), wall = 1. - smoothstep(.3, .85, abs(facing.y)); // -1 turned from the lamp .. 1 full on it
    float shade = mix(facing.y > 0. ? 1. : .22, .62 + .5 * lit, wall);
    totalEmissiveRadiance += (diffuseColor.rgb + .015 * up) * pool * pool * uLampGain * reach * shade;
  }
  totalEmissiveRadiance += (diffuseColor.rgb + .01) * vec3(.045, .04, .042) * uLampGain * .25; // the city's own glow
}
`;
/** Air between the eye and the thing seen: haze takes the sky's own colour, fog lies low. */
const AIR = /* glsl */ `
{
  vec3 ray = vLampAt - cameraPosition; float far = length(ray); vec3 d = ray / max(far, .01);
  float haze = 1. - exp(-far * uHaze * mix(1., .55, smoothstep(0., 600., cameraPosition.y)));
  vec3 behind = texture2D(uSkyMap, vec2(atan(d.z, d.x) / 6.2831853 + .5, sqrt(max(d.y, .012) / 1.5707963) * .995 + .0025)).rgb;
  outgoingLight = mix(outgoingLight, behind, haze);
  if (uFog.x > 0.) {
    float a = exp(-max(cameraPosition.y, 0.) / uFog.y), b = exp(-max(vLampAt.y, 0.) / uFog.y), dy = abs(cameraPosition.y - vLampAt.y);
    float depth = uFog.x * far * (dy > .5 ? uFog.y * abs(a - b) / dy : a);
    outgoingLight = mix(outgoingLight, uFogColour, 1. - exp(-depth));
  }
}
`;
/** The shadows of the clouds, on everything the sun shines on. */
const CLOUDS = /* glsl */ `uniform vec4 uShade;
float cell(vec2 i) { vec3 q = fract(vec3(i.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float puffs(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(cell(i), cell(i + vec2(1., 0.)), f.x), mix(cell(i + vec2(0., 1.)), cell(i + vec2(1.)), f.x), f.y); }
float clouded(vec3 at) { if (uShade.w <= 0.) return 1.; vec2 p = (at.xz + uShade.xy) / 760.; float n = puffs(p) * .55 + puffs(p * 2.3 + 7.) * .3 + puffs(p * 5.1 + 3.) * .15; return 1. - uShade.w * smoothstep(-.07, .07, n - (1. - uShade.z)); }
`;
const SUNNY = ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= clouded(vLampAt);');
/** Rain darkens rough ground and roofs, and lays a film on them that shines, deepest where the water stands. Paint and glass are smooth already. */
const WET = /* glsl */ `
if (uWet > 0.) {
  float open = smoothstep(.6, .95, inverseTransformDirection(normal, viewMatrix).y) * smoothstep(.42, .7, roughnessFactor) * uWet;
  if (open > .01) {
    gPool = (1. - gSoaks) * open * smoothstep(.36, .8, puffs(vLampAt.xz / 23.) * .6 + puffs(vLampAt.zx / 5.3) * .4); diffuseColor.rgb *= 1. - .42 * open - .16 * gPool; roughnessFactor = mix(roughnessFactor, mix(.44, .16, gPool), open * (1. - gSoaks)); // water stands on paving, and sinks into grass
    gFilm = (1. - gSoaks) * open * .3 + gPool * .4;
  }
}
`;
/** What a wet place shows of the sky: more the flatter one looks at it. */
const MIRROR = /* glsl */ `
if (gFilm > 0.) { vec3 to = normalize(vLampAt - cameraPosition); float up = max(-to.y, .012); outgoingLight += gFilm * (.04 + .42 * pow(1. - min(up, 1.), 4.)) * texture2D(uSkyMap, vec2(atan(to.z, to.x) / 6.2831853 + .5, sqrt(up / 1.5707963) * .995 + .0025)).rgb; }
`;
/** Lets a material take the apron floodlights and stand in the scene's air. */
export function lampLit<T extends Material>(material: T): T {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = function (this: Material, shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, { uLamps: shared.uLamps, uLampRect: shared.uLampRect, uLampGain: shared.uLampGain, uSkyMap: shared.uSkyMap, uHaze: shared.uHaze, uFog: shared.uFog, uFogColour: shared.uFogColour, uShade: shared.uShade, uWet: shared.uWet });
    shader.vertexShader = put(put(shader.vertexShader, 'common', 'varying vec3 vLampAt;'), 'fog_vertex', `{ vec4 lw = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
      #endif
      vLampAt = (modelMatrix * lw).xyz; }`);
    shader.fragmentShader = put(put(shader.fragmentShader, 'common', 'varying vec3 vLampAt; float gHigh = 0.; uniform sampler2D uLamps; uniform vec4 uLampRect; uniform float uLampGain; uniform sampler2D uSkyMap; uniform float uHaze; uniform vec2 uFog; uniform vec3 uFogColour; uniform float uWet; float gPool = 0., gFilm = 0., gSoaks = 0.;\n' + CLOUDS), 'emissivemap_fragment', LAMP)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${WET}`)
      .replace('#include <lights_fragment_begin>', SUNNY).replace('#include <opaque_fragment>', `${MIRROR}${AIR}\n#include <opaque_fragment>`);
  };
  return material;
}
