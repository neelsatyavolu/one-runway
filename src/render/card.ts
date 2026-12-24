/** What the browser draws with, as it tells it; null when it cannot draw in 3D at all. */
let found: string | null | undefined;
function card(): string | null {
  if (found !== undefined) return found;
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return (found = null);
  const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext();
  return (found = name);
}
/** False when the browser would draw with the processor instead of a graphics card: dozens of times slower, and no setting makes up for it. */
export function hasCard(): boolean { const name = card(); return name !== null && !/swiftshader|llvmpipe|software|basic render/i.test(name); }

/** Graphics built into older or cheaper laptops, for which the whole scene is too much. Browsers that hide the name give one like it. */
const SMALL = /intel.*\b(u?hd|gma|iris)\b(?!.*xe)|radeon.*\b(r[2-7]|hd|vega (3|6|8))\b|geforce.*\b(gt|mx ?1\d\d|[4-9]\d\dm)\b|mali-|adreno.* [3-6]\d\d|powervr|videocore/i;
export const isSmall = (name: string): boolean => SMALL.test(name);
/** Is this a computer that should begin with the light version of the airport? `memory` is in GB, where the browser tells it. */
export function isLight(): boolean {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8; return isSmall(card() ?? '') || memory <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
}
