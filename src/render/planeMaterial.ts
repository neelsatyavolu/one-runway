// The aircraft paint shader, adapted from Airports 3D (Flightline): each vertex says what it is made of, and
// painted ones take their colour from the airline's livery texture. One material per plane.
import { DoubleSide, MeshStandardMaterial, type Texture, Vector4 } from 'three';
import type { SkinPlace } from './modelFile.ts';
import { shared, lampLit } from './shared.ts';

const PANE_BASE = 8;
const PANE_STEP = 4;
const VERTEX_PARS = /* glsl */ `
attribute float _zone;
attribute vec2 _liv;
uniform vec4 uState; // which plane, gear down 0..1, engines running 0/1
uniform float uTime;
varying float vZone;
varying vec2 vLiv;
varying vec3 vModel;
`;
const VERTEX = /* glsl */ `
vZone = _zone;
vLiv = _liv;
{
  int zone = int(_zone + 0.5);
  if (zone == 8 || zone == 9 || zone == 16) {
    float up = 1.0 - uState.y;
    if (up > 0.0) transformed.y = mix(transformed.y, _liv.y, up);
    if (up > 0.97) transformed = vec3(0.0, _liv.y, 0.0);
  }
  if ((zone == 18 || zone == 19) && uState.z > 0.5) {
    float a = uTime * (zone == 18 ? 17.0 : 31.0);
    mat2 spin = mat2(cos(a), sin(a), -sin(a), cos(a));
    if (zone == 18) transformed.xz = spin * (transformed.xz - _liv) + _liv;
    else transformed.xy = spin * (transformed.xy - _liv) + _liv;
  }
}
vModel = transformed;
`;
const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uLivery;
uniform float uFreighter;

uniform float uDark;
uniform vec4 uSkinLeft;
uniform vec4 uSkinRight;
varying float vZone;
varying vec2 vLiv;
uniform vec4 uState;
varying vec3 vModel;

// the zones that are painted, as listed in models/aircraft/zones.py
bool painted(int z) { return z <= 4 || z == 10 || z == 21; }


// A cabin window from outside: dark grey glass (some with the blind down) in a frame of the
// paint around it, darkened, so a row reads as small panes and not as black holes through the
// titles on white paint, nor as pale beads on dark paint. panel is the livery behind the
// pane, found through the fuselage side views (uSkinLeft/Right); a model whose views are not
// known (uSkinLeft.x below -1) keeps a light grey frame. liv.x above ${PANE_BASE - 2} carries
// the pane's own coordinates (modelFile.ts paneCoordinates); a strip of glass seen through
// holes in the skin (liv.x 1) has none: the livery paints the frames round those holes
// (paintkit WINDOW_HOLES), and the glass is a little lighter, as the holes are larger than the
// panes on photographs.
const float PANE_FRAME = 0.5;
vec3 cabinPane(vec2 liv, vec3 panel) {
  vec3 glass = vec3(0.050, 0.056, 0.064);
  if (liv.x < ${PANE_BASE - 2}.0) return vec3(0.075, 0.080, 0.088);
  float shade = floor((liv.x - ${PANE_BASE - 2}.0) / ${PANE_STEP}.0);
  vec2 p = vec2(liv.x - ${PANE_BASE}.0 - ${PANE_STEP}.0 * shade, liv.y);
  // a lowered blind is pale behind the glass, over the upper part of the pane
  if (shade > 2.5 && p.y > -0.2) glass = vec3(0.20, 0.19, 0.17);
  float frame = smoothstep(0.66, 0.8, length(p));
  vec3 rim = uSkinLeft.x > -1.5 ? panel * PANE_FRAME : vec3(0.40, 0.41, 0.43);
  return mix(glass, rim, frame);
}
`;
const COLOUR = /* glsl */ `
int zone = int(vZone + 0.5);
vec3 albedo = vec3(0.42);
// sampled outside any branch, so neighbouring pixels agree on the mip level
vec3 livery = texture2D(uLivery, vLiv).rgb * 0.88;
// a freighter has no cabin windows: its panes take the paint of the side view behind them
bool blanked = zone == 7 && vLiv.x > 0.5 && uFreighter > 0.5;
vec4 skin = vModel.x < 0.0 ? uSkinLeft : uSkinRight;
vec3 panel = texture2D(uLivery, skin.xy + vModel.zy * (skin.zw - skin.xy)).rgb * 0.88;
if (painted(zone)) {
  albedo = livery;
  if (zone == 10) albedo = livery * 0.55; // the fan sits in the shade of its duct
}

else if (blanked) albedo = panel;
else if (zone == 5) albedo = vec3(0.60, 0.62, 0.64);
else if (zone == 6) albedo = vec3(0.012);
else if (zone == 7 && vLiv.x > 0.5) albedo = cabinPane(vLiv, panel);
// the flight deck panes (liv.x 0) throw back more of the sky
else if (zone == 7) albedo = vec3(0.016, 0.024, 0.034);
else if (zone == 8 || zone == 20) albedo = vec3(0.33, 0.34, 0.35);
else if (zone == 9) albedo = vec3(0.009);
else if (zone == 16) albedo = vec3(0.55, 0.57, 0.59);
else if (zone == 17) albedo = vec3(0.15, 0.125, 0.105);
else if (zone == 18 || zone == 19) albedo = vec3(0.018);
else if (zone == 22) albedo = vec3(0.16, 0.17, 0.18);
else if (zone == 23) albedo = vec3(0.07, 0.075, 0.085);
diffuseColor.rgb = albedo;

`;
const SURFACE = /* glsl */ `
{
  int z = int(vZone + 0.5);
  // glossy paint over metal and composite
  roughnessFactor = 0.26;
  metalnessFactor = 0.10;
  if (painted(z)) { roughnessFactor = 0.38; metalnessFactor = 0.0; }
  // matt enough that a low sun does not burn the whole wing out
  if (z == 3) { roughnessFactor = 0.55; metalnessFactor = 0.15; }
  else if (z == 5) { roughnessFactor = 0.22; metalnessFactor = 0.92; }
  else if (z == 7 && !(vLiv.x > 0.5 && uFreighter > 0.5)) { roughnessFactor = vLiv.x > 0.5 ? 0.4 : 0.05; metalnessFactor = vLiv.x > 0.5 ? 0.0 : 0.45; }
  else if (z == 6 || z == 9 || z == 18 || z == 19) { roughnessFactor = 0.86; metalnessFactor = 0.0; }
  else if (z == 8 || z == 17 || z == 20) { roughnessFactor = 0.42; metalnessFactor = 0.65; }
  else if (z == 10 || z == 23) { roughnessFactor = 0.34; metalnessFactor = 0.7; }
}
`;
const NIGHT = /* glsl */ `
if (uDark > 0.001) {
  int z = int(vZone + 0.5);
  if (z == 7 && vLiv.x > 0.5 && uFreighter < 0.5) {
    // some airframes stand dark overnight
    float awake = step(0.2, fract((uState.x + 2.0) * 0.618));
    totalEmissiveRadiance += vec3(1.0, 0.80, 0.52) * 0.85 * uDark * awake;
  } else if (z == 1) {
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.86) * 0.22 * uDark;
  }
}
`;
const DETAIL_PARS = /* glsl */ `
uniform sampler2D uDetailNormal;
uniform sampler2D uDetailOrm;
// the maps are laid out as the liveries are; other zones' liv is (0, 0) or a fold height
bool bakes(int z) { return painted(z); }
`;
const DETAIL_NORMAL = /* glsl */ `
{
  vec3 mapN = texture2D(uDetailNormal, vLiv).xyz * 2.0 - 1.0;
  mapN.y = -mapN.y; // the layout counts v down
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vLiv), st1 = dFdy(vLiv);
  vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x;
  vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float k = det == 0.0 ? 0.0 : inversesqrt(det);
  if (bakes(int(vZone + 0.5))) normal = normalize(mat3(T * k, B * k, normal) * mapN);
}
`;
const DETAIL_SURFACE = /* glsl */ `
vec3 detailOrm = texture2D(uDetailOrm, vLiv).rgb;
float detailAo = 1.0;
if (bakes(int(vZone + 0.5))) {
  detailAo = detailOrm.r;
  roughnessFactor = detailOrm.g;
  metalnessFactor = max(metalnessFactor, detailOrm.b);
}
`;
const DETAIL_OCCLUSION = 'reflectedLight.indirectDiffuse *= detailAo; reflectedLight.indirectSpecular *= detailAo;';

export interface Paint {
  livery: Texture;
  skin: SkinPlace | null;
  freighter: boolean;
  detail?: { normal: Texture; orm: Texture };
}
export interface PlaneMaterial { material: MeshStandardMaterial; state: Vector4; livery: { value: Texture } }

export function planeMaterial({ livery, skin, freighter, detail }: Paint): PlaneMaterial {
  const nowhere = new Vector4(-2, -2, -1, -1), state = new Vector4(0, 1, 0, 1), paint = { value: livery };
  const material = new MeshStandardMaterial({ side: DoubleSide, envMapIntensity: 1 });
  const uniforms = {
    uLivery: paint, uState: { value: state }, uFreighter: { value: freighter ? 1 : 0 }, uTime: shared.uTime, uDark: shared.uDark,
    uSkinLeft: { value: skin ? new Vector4(...skin.left) : nowhere }, uSkinRight: { value: skin ? new Vector4(...skin.right) : nowhere },
    ...(detail ? { uDetailNormal: { value: detail.normal }, uDetailOrm: { value: detail.orm } } : {}),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    let f = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}${detail ? DETAIL_PARS : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${SURFACE}${detail ? DETAIL_SURFACE : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${NIGHT}`);
    if (detail) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${DETAIL_NORMAL}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${DETAIL_OCCLUSION}`);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => (detail ? 'plane-detail' : 'plane');
  lampLit(material);
  return { material, state, livery: paint };
}
