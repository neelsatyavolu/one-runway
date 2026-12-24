// Painted lines that never break up: one thinner than a pixel is drawn a pixel wide and fainter by as much, so that far off it fades instead of
// falling into dashes. For shaders of flat paint on the ground.

/** How many of the pixels really drawn a metre spans at one metre's distance; never more than on an ordinary screen, or lines would be hair-thin on a sharp one. */
export const uPixels = { value: 1000 };
export const setPixels = (pixels: number, ratio: number): void => { uPixels.value = pixels * Math.min(1, ratio); };

/** `wider(at, way, half, pixels)`: metres to add on each side of a line `half` as wide as twice that, at a place whose edge moves along `way`, for it to span so many pixels.
 * `fainter(half, add, free)`: how strongly it is then painted, when the first `free` metres cost nothing. */
export const THIN = /* glsl */ `
uniform float uPixels;
float wider(vec3 at, vec2 way, float half_, float pixels) {
  vec3 to = at - cameraPosition, n = vec3(way.x, 0., way.y) / max(length(way), 1e-4); float far = length(to); to /= far;
  float slant = max(.05, length(n - dot(n, to) * to)); // seen along the ground a line across the view is thinner still
  return clamp(pixels * .5 * far / uPixels / slant - half_, 0., 24.);
}
float fainter(float half_, float add, float free) { return (half_ + min(add, free)) / (half_ + add); }`;
