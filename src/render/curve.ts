// From the light in the scene to the screen: a film-like curve that keeps its colour in the highlights, then a light grade.
// The same whether the picture goes through finish.ts or straight to the screen.
import { ShaderChunk } from 'three';

/** `finished(light)`: screen brightness, linear, 0 to 1. */
export const CURVE = /* glsl */ `
vec3 finished(vec3 c) {
  // ACES as fitted by Stephen Hill, run half on the whole colour and half on its brightness alone: all of it bleaches a sunlit ramp, none of it looks painted
  const mat3 into = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), out_ = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
  c /= .6; vec3 a = into * c; a = (a * (a + .0245786) - .000090537) / (a * (.983729 * a + .4329510) + .238081); a = clamp(out_ * a, 0., 1.);
  float l = dot(c, vec3(.2126, .7152, .0722)), m = (l * (l + .0245786) - .000090537) / (l * (.983729 * l + .4329510) + .238081); vec3 b = c * (m / max(l, 1e-4)); float top = max(b.r, max(b.g, b.b)); b = mix(b, vec3(m), clamp((top - .85) / 1.2, 0., 1.));
  c = clamp(mix(a, b, .45), 0., 1.);
  float g = dot(c, vec3(.2126, .7152, .0722));
  c = max(vec3(0.), mix(vec3(g), c, 1.1)); // a little more colour
  c = mix(c, c * c * (3. - 2. * c), .16); // and a little more depth
  return c;
}`;
/** Puts the curve in the place three.js keeps for one of our own, for whatever is drawn straight to the screen. */
export function useCurve(): void {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `${CURVE}\nvec3 CustomToneMapping( vec3 color ) { return finished(color * toneMappingExposure); }`);
}
