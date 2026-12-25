// Side streets of the neighbourhoods: worn asphalt between pavements, too quiet to need lines or traffic.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { patch } from './shared.ts';
import { ATL } from './site.ts';

const STEP = 14;

/** `half`: how wide each side of the middle, pavement and all; `kerb`: how much of that is road. */
export function streets(list: readonly (readonly number[])[], height: (x: number, z: number) => number, half = 6.4, kerb = 4.6): Mesh {
  const at: number[] = [], uv: number[] = [], ix: number[] = [];
  for (const s of list) {
    // even steps, so the ribbon follows the slope
    const line: [number, number][] = [[s[0]! / 10, s[1]! / 10]];
    for (let i = 2; i < s.length; i += 2) {
      const [ax, az] = line[line.length - 1]!, bx = s[i]! / 10, bz = s[i + 1]! / 10, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
      for (let k = 1; k <= n; k++) line.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    let along = 0; const first = at.length / 3;
    line.forEach(([x, z], i) => {
      const a = line[Math.max(0, i - 1)]!, c = line[Math.min(line.length - 1, i + 1)]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L;
      if (i) along += Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1]);
      for (const side of [-1, 0, 1]) { const px = x + nx * half * side, pz = z + nz * half * side; at.push(px, height(px, pz) + (side ? 0.03 : 0.08), pz); uv.push(along, side * half); }
      if (i) for (const k of [0, 1]) { const q = first + i * 3 + k; ix.push(q - 3, q, q - 2, q, q + 1, q - 2); }
    });
  }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = patch(new MeshStandardMaterial({ roughness: 0.92, side: 2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), {
    key: `streets${kerb}`, normal: 'if (!gl_FrontFacing) normal = -normal;',
    color: `float side = abs(vSurf.y), n = texture2D(uNoise, vWorld.xz / 6.).r, wide = texture2D(uNoise, vec2(vSurf.x / 47., vSurf.y / 6.)).b, w = max(fwidth(vSurf.y), .02), walk = clamp((side - ${kerb.toFixed(1)}) / w + .5, 0., 1.);
      diffuseColor.rgb = mix(${ATL ? 'vec3(.2, .197, .188)' : 'vec3(.105, .104, .102)'} * (.7 + .3 * n + .35 * wide), vec3(.35, .335, .3) * (.8 + .25 * n) * (1. - .3 * stripe(vSurf.x, 1.6, 0., .05) * shown(.3)), walk);`,
    emissive: `if (uDark > .01) { vec2 q = vec2(mod(vSurf.x, 46.) - 23., vSurf.y - 5. * (mod(floor(vSurf.x / 46.), 2.) * 2. - 1.)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .74, .46) * uDark * (1.5 * exp(-dot(q, q) / 80.) + .07); }`,
  });
  const mesh = new Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
