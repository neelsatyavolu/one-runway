// How true the packed pictures stay: signal to noise against the originals, in decibels. node tools/packed.mjs [astc] (needs the dev server)
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('console', (m) => console.log(m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.goto('http://localhost:5199/licences.html').catch(() => {});
console.log(await p.evaluate(async (astc) => {
  const { WebGLRenderer } = await import('/node_modules/.vite/deps/three.js'), { Packer } = await import('/src/render/compress.ts'), { picture } = await import('/src/render/land.ts');
  const r = new WebGLRenderer(), gl = r.getContext(), out = []; if (astc) { const real = gl.getExtension.bind(gl); gl.getExtension = (n) => (n === 'EXT_texture_compression_bptc' ? null : real(n)); }
  const show = (t, l, w, h) => { // what a shader sees in one level
    const s = (k, x) => { const o = gl.createShader(k); gl.shaderSource(o, x); gl.compileShader(o); return o; }, g = gl.createProgram();
    gl.attachShader(g, s(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }')); gl.attachShader(g, s(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform sampler2D t; uniform int l; out vec4 o; void main() { o = vec4(pow(texelFetch(t, ivec2(gl_FragCoord.xy), l).rgb, vec3(1. / 2.2)), 1.); }')); gl.linkProgram(g); gl.useProgram(g);
    const c = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, c); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0);
    gl.bindTexture(gl.TEXTURE_2D, r.properties.get(t).__webglTexture); gl.uniform1i(gl.getUniformLocation(g, 'l'), l); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(c); r.resetState(); return px;
  };
  const pk = new Packer(r);
  for (const u of ['world-sfo/near', 'world-sfo/mid', 'world-sfo/far', 'world-sfo/roofs', 'world/near', 'liveries/b738/AAL', 'liveries/b739/ASA', 'liveries/b738/SWA', 'liveries/b739/ASA.small', 'liveries/b77w/UAL', 'liveries/e75l/UAL']) {
    const t = await picture(`/${u}.webp`, true, 8), { width: w, height: h } = t.userData.size; r.initTexture(t); const was = [0, 3].map((l) => show(t, l, w >> l, h >> l)); gl.finish();
    const s = performance.now(), n = +pk.pack(t); show(t, 9, 1, 1); const ms = performance.now() - s;
    out.push(`${u} ${w}x${h} packed ${n} in ${ms.toFixed(0)} ms; dB ` + [0, 3].map((l, i) => { const x = show(t, l, w >> l, h >> l), y = was[i]; let e = 0, m = 0; for (let k = 0; k < x.length; k++) if (k % 4 < 3) { const d = x[k] - y[k]; e += d * d; m = Math.max(m, Math.abs(d)); } return `level ${l}: ${(10 * Math.log10(65025 / (e / (x.length * 0.75)))).toFixed(1)} (worst ${m})`; }).join(', '));
    t.dispose();
  }
  return out.join('\n');
}, process.argv[2] === 'astc'));
await b.close();
