// Big pictures packed to a quarter of their size once they are on the graphics card: the card itself fits every 4 by 4
// block (BC7 on computers, ASTC on phones) and copies the result into a new texture, so nothing more is downloaded.
import { SRGBColorSpace, type Texture, type WebGLRenderer } from 'three';

/** Fits a line through a block's colours, then settles its ends by least squares. */
const FIT = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uFrom; uniform int uLevel; uniform bool uCurve; out uvec4 block;
vec3 c[16]; int at[16];
vec3 back(vec3 v) { return uCurve ? mix(v * 12.92, 1.055 * pow(max(v, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, v)) : v; }
void place(vec3 a, vec3 b, float top) { vec3 d = b - a; float l = max(dot(d, d), 1e-4); for (int i = 0; i < 16; i++) at[i] = int(clamp(floor(dot(c[i] - a, d) / l * top + .5), 0., top)); }
void ends(out vec3 a, out vec3 b, float top) {
  ivec2 size = textureSize(uFrom, uLevel), o = ivec2(gl_FragCoord.xy) * 4; vec3 mid = vec3(0.), lo = vec3(255.), hi = vec3(0.);
  for (int i = 0; i < 16; i++) { c[i] = back(texelFetch(uFrom, min(o + ivec2(i & 3, i >> 2), size - 1), uLevel).rgb) * 255.; mid += c[i] / 16.; lo = min(lo, c[i]); hi = max(hi, c[i]); }
  vec3 xx = vec3(0.), xy = vec3(0.); for (int i = 0; i < 16; i++) { vec3 d = c[i] - mid; xx += d * d; xy += d.xyz * d.yzx; } // rr gg bb, rg gb br
  vec3 axis = hi - lo + 1e-3; if (xy.x < 0. && xy.z < 0.) axis.x = -axis.x; else if (xy.x < 0. && xy.y < 0.) axis.y = -axis.y; else if (xy.y < 0. && xy.z < 0.) axis.z = -axis.z;
  for (int i = 0; i < 5; i++) { vec3 n = vec3(dot(axis, vec3(xx.x, xy.x, xy.z)), dot(axis, vec3(xy.x, xx.y, xy.y)), dot(axis, vec3(xy.z, xy.y, xx.z))); float m = max(max(abs(n.x), abs(n.y)), abs(n.z)); if (m < 1e-3) break; axis = n / m; }
  axis = normalize(axis); float from = 1e9, to = -1e9; for (int i = 0; i < 16; i++) { float t = dot(c[i] - mid, axis); from = min(from, t); to = max(to, t); }
  a = clamp(mid + axis * from, 0., 255.); b = clamp(mid + axis * to, 0., 255.);
  for (int k = 0; k < 2; k++) {
    place(a, b, top); float aa = 0., ab = 0., bb = 0.; vec3 ca = vec3(0.), cb = vec3(0.);
    for (int i = 0; i < 16; i++) { float w = float(at[i]) / top, v = 1. - w; aa += v * v; ab += v * w; bb += w * w; ca += v * c[i]; cb += w * c[i]; }
    float det = aa * bb - ab * ab; if (det < 1e-3) break; a = clamp((ca * bb - cb * ab) / det, 0., 255.); b = clamp((cb * aa - ca * ab) / det, 0., 255.);
  }
}`;
/** BC7, mode 6: ends of 7 bits and a shared low one, sixteen steps between them. */
const BC7 = /* glsl */ `
// 7 bits a colour, and whichever low bit lies nearer for all three
uvec4 round7(vec3 v) { vec3 e = clamp(floor(v / 2. + .5), 0., 127.), o = clamp(floor((v - 1.) / 2. + .5), 0., 127.), x = v - e * 2., y = v - o * 2. - 1.; return dot(x, x) < dot(y, y) ? uvec4(uvec3(e), 0u) : uvec4(uvec3(o), 1u); }
void main() {
  vec3 a, b; ends(a, b, 15.); uvec4 p = round7(a), q = round7(b);
  place(vec3(p.rgb * 2u + p.a), vec3(q.rgb * 2u + q.a), 15.); if (p == q) for (int i = 0; i < 16; i++) at[i] = 0;
  if (at[0] > 7) { uvec4 t = p; p = q; q = t; for (int i = 0; i < 16; i++) at[i] = 15 - at[i]; } // the first step has no top bit
  block.x = 64u | p.r << 7 | q.r << 14 | p.g << 21 | q.g << 28; block.y = q.g >> 4 | p.b << 3 | q.b << 10 | 127u << 17 | 127u << 24 | p.a << 31;
  uint lo = q.a | uint(at[0]) << 1, hi = 0u; for (int i = 1; i < 8; i++) lo |= uint(at[i]) << (4 * i); for (int i = 0; i < 8; i++) hi |= uint(at[i + 8]) << (4 * i);
  block.z = lo; block.w = hi;
}`;
/** ASTC, 4 by 4: ends of 8 bits, eight steps between them, kept from the top bit down. */
const ASTC = /* glsl */ `
void main() {
  vec3 a, b; ends(a, b, 7.); uvec3 p = uvec3(floor(a + .5)), q = uvec3(floor(b + .5));
  if (q.r + q.g + q.b < p.r + p.g + p.b) { uvec3 t = p; p = q; q = t; }
  place(vec3(p), vec3(q), 7.); if (p == q) for (int i = 0; i < 16; i++) at[i] = 0;
  uvec4 o = uvec4(83u | 8u << 13, 0u, 0u, 0u); uint v[6] = uint[6](p.r, q.r, p.g, q.g, p.b, q.b);
  for (int i = 0; i < 6; i++) { int s = 17 + i * 8, w = s >> 5, k = s & 31; o[w] |= v[i] << k; if (k > 24) o[w + 1] |= v[i] >> (32 - k); }
  for (int i = 0; i < 48; i++) { int s = 127 - i; o[s >> 5] |= (uint(at[i / 3]) >> (i % 3) & 1u) << (s & 31); }
  block = o;
}`;
const COVER = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';

/** The packed kind this card can show, plain and with the sRGB curve, and the shader that makes it. */
function kind(gl: WebGL2RenderingContext): { plain: number; curved: number; main: string } | null {
  const b = gl.getExtension('EXT_texture_compression_bptc') as { COMPRESSED_RGBA_BPTC_UNORM_EXT: number; COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT: number } | null;
  if (b) return { plain: b.COMPRESSED_RGBA_BPTC_UNORM_EXT, curved: b.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT, main: BC7 };
  const a = gl.getExtension('WEBGL_compressed_texture_astc') as { COMPRESSED_RGBA_ASTC_4x4_KHR: number; COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR: number } | null;
  return a ? { plain: a.COMPRESSED_RGBA_ASTC_4x4_KHR, curved: a.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR, main: ASTC } : null;
}

/** Swaps pictures already on the card for packed ones. They lose their alpha. Where the card cannot, they stay as they are. */
export class Packer {
  private readonly renderer: WebGLRenderer; private readonly how: ReturnType<typeof kind>; private readonly program: WebGLProgram | null = null;
  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer; const gl = renderer.getContext() as WebGL2RenderingContext; this.how = kind(gl); if (!this.how) return;
    const part = (type: number, text: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const program = gl.createProgram(), v = part(gl.VERTEX_SHADER, COVER), f = part(gl.FRAGMENT_SHADER, FIT + this.how.main);
    gl.attachShader(program, v); gl.attachShader(program, f); gl.linkProgram(program); gl.deleteShader(v); gl.deleteShader(f); this.program = program;
  }
  /** One picture that `size` was noted on, as `picture` and the pourer do. */
  pack(t: Texture): boolean {
    if (!this.how || !this.program) return false; const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) { console.warn('pictures stay unpacked', gl.getProgramInfoLog(this.program)); return false; }
    const done = one(this.renderer, gl, this.program, t, this.how), depth = this.renderer.state.buffers.depth, reversed = depth.getReversed();
    this.renderer.resetState(); depth.setReversed(reversed); depth.setClear(1); return done; // the reset forgets it, and with it the fine depths far off
  }
}

function one(renderer: WebGLRenderer, gl: WebGL2RenderingContext, program: WebGLProgram, t: Texture, how: { plain: number; curved: number }): boolean {
  const held = renderer.properties.get(t) as { __webglTexture?: WebGLTexture }, from = held.__webglTexture; if (!from) return false;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from); while (gl.getError()) { /* not ours */ }
  const { width, height } = t.userData.size as { width: number; height: number }, wide = Math.ceil(width / 4), high = Math.ceil(height / 4), levels = Math.floor(Math.log2(Math.max(width, height))) + 1, form = t.colorSpace === SRGBColorSpace ? how.curved : how.plain;
  const to = gl.createTexture(), blocks = gl.createTexture(), frame = gl.createFramebuffer(), store = gl.createBuffer(), none = gl.createVertexArray();
  gl.bindTexture(gl.TEXTURE_2D, blocks); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, wide, high);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, blocks, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store); gl.bufferData(gl.PIXEL_PACK_BUFFER, wide * high * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, to); gl.texStorage2D(gl.TEXTURE_2D, levels, form, width, height);
  gl.bindVertexArray(none); for (const k of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(k); gl.colorMask(true, true, true, true);
  gl.useProgram(program); gl.uniform1i(gl.getUniformLocation(program, 'uFrom'), 0); gl.uniform1i(gl.getUniformLocation(program, 'uCurve'), t.colorSpace === SRGBColorSpace ? 1 : 0);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  for (let l = 0; l < levels; l++) {
    const w = Math.max(1, width >> l), h = Math.max(1, height >> l), bw = Math.ceil(w / 4), bh = Math.ceil(h / 4);
    gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform1i(gl.getUniformLocation(program, 'uLevel'), l); gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store); gl.readPixels(0, 0, bw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, to); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, store); gl.compressedTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, w, h, form, bw * bh * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  }
  const good = gl.getError() === gl.NO_ERROR && !gl.isContextLost();
  if (good) {
    const wide_ = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, from);
    const same = [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER].map((k) => [k, gl.getTexParameter(gl.TEXTURE_2D, k) as number] as const);
    gl.bindTexture(gl.TEXTURE_2D, to); for (const [k, x] of same) gl.texParameteri(gl.TEXTURE_2D, k, x); if (wide_) gl.texParameterf(gl.TEXTURE_2D, wide_.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, t.anisotropy));
    held.__webglTexture = to;
  }
  gl.deleteTexture(good ? from : to); gl.deleteTexture(blocks); gl.deleteFramebuffer(frame); gl.deleteBuffer(store); gl.deleteVertexArray(none);
  return good;
}
