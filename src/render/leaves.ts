// A tree seen from close by: limbs, a dark heart, and leaves in clusters drawn on small cards.
import { type BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { Builder } from './solids.ts';

/** Tags that tell the tree shader what a face is. */
export const LEAF = 2, FROND = 3;
const some = (k: number): number => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const LUMPS = [[0, 1.75, 0, 0.7], [0.52, 1.42, 0.15, 0.52], [-0.45, 1.4, 0.35, 0.52], [-0.15, 1.34, -0.52, 0.54], [0.3, 2.02, -0.28, 0.44], [0.12, 1.3, 0.55, 0.46]] as const;

export function leafyCrown(): BufferGeometry {
  const b = new Builder(), bark = [0.13, 0.1, 0.07] as const; b.tube(0, 0, 0, 0.085, 1.15, bark, 0.055, 8);
  LUMPS.forEach(([cx, cy, cz, r], n) => {
    const core = new IcosahedronGeometry(r * 0.72, 1); core.deleteAttribute('uv'); core.scale(1, 0.85, 1); core.translate(cx, cy, cz); b.add(core, [0.016, 0.026, 0.01]);
    const count = Math.round(150 * r), up = new Vector3(), out = new Vector3(), side = new Vector3();
    b.tag = LEAF;
    for (let i = 0; i < count; i++) {
      const k = n * 1000 + i, y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + n, f = Math.sqrt(1 - y * y); if (y < -0.72) continue;
      out.set(f * Math.cos(a), y, f * Math.sin(a)); const deep = 0.82 + 0.26 * some(k), size = 0.15 + 0.07 * some(k + 0.3), at = new Vector3(cx + out.x * r * deep, cy + out.y * r * deep * 0.88, cz + out.z * r * deep);
      // tilted at random off the surface, so the crown is rough and lets the dark through
      const face = out.clone().add(new Vector3(some(k + 0.1) - 0.5, some(k + 0.2) - 0.3, some(k + 0.4) - 0.5).multiplyScalar(1.5)).normalize(); side.set(some(k + 0.5) - 0.5, some(k + 0.6) - 0.5, some(k + 0.7) - 0.5).cross(face).normalize().multiplyScalar(size); up.copy(face).cross(side).normalize().multiplyScalar(size);
      const lit = (0.62 + 0.5 * some(k + 0.8)) * (0.72 + 0.34 * (y + 1) / 2) * (0.7 + 0.3 * deep), c = (u: number, v: number) => at.clone().addScaledVector(side, u).addScaledVector(up, v), s = n * 7 + i;
      b.quad(c(-1, -1), c(-1, 1), c(1, 1), c(1, -1), out.clone().lerp(face, 0.25).normalize(), [0.15 * lit, 0.21 * lit, 0.07 * lit], [s, 0, s, 1, s + 1, 1, s + 1, 0]);
    }
    b.tag = 1;
  });
  return b.build();
}
/** Leaves on a card, in two layers, and leaflets along a frond; far off both close up. */
export const LEAVES = /* glsl */ `
  if (vColor.a > 1.5 && vColor.a < 2.5) {
    float best = 9., own = 0.;
    for (int k = 0; k < 2; k++) { vec2 g = vSurf * 4. + float(k) * vec2(.5, .37), id = floor(g), f = fract(g) - .5; float r = hash12(id + float(k) * 19.), a = r * 6.283; vec2 q = vec2(f.x * cos(a) + f.y * sin(a), f.y * cos(a) - f.x * sin(a)); float d = abs(q.y) * 2.5 - .5 * (1. - 4.4 * q.x * q.x); if (d < best) { best = d; own = r; if (d < 0.) diffuseColor.rgb = vColor.rgb * (.66 + .7 * fract(r * 13.)) * (1. - .3 * smoothstep(.035, .0, abs(q.y))); } }
    if (best > 0.) discard;
  } else if (vColor.a > 2.5) {
    float v = abs(vSurf.y - .5) * 2., comb = fract(vSurf.x * 34. - v * 2.6), fine = shown(.5);
    if (fine > .35 && v > .1 && comb > .7 - .3 * v) discard; diffuseColor.rgb *= 1. - .35 * fine * smoothstep(.16, .05, v);
  }
`;
