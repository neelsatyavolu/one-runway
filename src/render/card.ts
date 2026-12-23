/** False when the browser would draw with the processor instead of a graphics card: dozens of times slower, and no setting makes up for it. */
export function hasCard(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
  const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}
