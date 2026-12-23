// The airport's own fence: chain-link along the outside of the ramps, wherever nothing else stands there.
import { Mesh, MeshStandardMaterial } from 'three';
import airfield from '../../data/ksan/airfield.json' with { type: 'json' };
import type { P2 } from '../sim/geom.ts';
import { clearOfWings, paved } from './clear.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

const STEEL: RGB = [0.33, 0.34, 0.35], OUT = 7, STEP = 3;
/** Posts `OUT` metres outside the pavement, in the part of the field `inside` says, clear of roads and buildings. */
export function fenceLine(inside: (x: number, z: number) => boolean, free: (x: number, z: number) => boolean): [P2, P2][] {
  const out: [P2, P2][] = [], fine = ([x, z]: P2) => inside(x, z) && !paved(x, z) && clearOfWings(x, z, 6) && free(x, z);
  for (const ring of airfield.pavement as unknown as P2[][]) for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!, b = ring[(i + 1) % ring.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue;
    const u: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], side = paved(mid[0] - u[1] * 2, mid[1] + u[0] * 2) ? -1 : 1;
    const at = (d: number): P2 => [a[0] + u[0] * d - u[1] * OUT * side, a[1] + u[1] * d + u[0] * OUT * side], n = Math.max(1, Math.round(L / STEP));
    for (let k = 0; k < n; k++) { const p = at((L * k) / n), q = at((L * (k + 1)) / n); if (fine(p) && fine(q)) out.push([p, q]); }
  }
  return out;
}
export function fence(line: readonly [P2, P2][]): Mesh {
  const b = new Builder(), w = new Builder(); b.tag = w.tag = 0;
  for (const [p, q] of line) {
    const h = Math.atan2(q[1] - p[1], q[0] - p[0]), L = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    b.box(p[0], 0, p[1], 0.07, 2.5, 0.07, STEEL, h); for (const y of [0.12, 2.4]) b.box(x, y, z, L, 0.05, 0.05, STEEL, h);
    w.box(x, 0.15, z, L, 2.2, 0.012, STEEL, h);
  }
  const posts = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), { key: 'plain-colour' })); posts.receiveShadow = true;
  // wires close by; from farther off, the haze they add up to
  const wires = new Mesh(w.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, depthWrite: false }), { key: 'fence',
    color: `{ vec2 g = vec2(vWorld.x + vWorld.z, vWorld.y); vec2 d = .5 - abs(fract(vec2(g.x + g.y, g.x - g.y) / .16) - .5); float w = fwidth(g.x) + fwidth(g.y); diffuseColor.a = mix(.13, 1. - smoothstep(.02, .06, min(d.x, d.y)), 1. - smoothstep(.02, .07, w)); }` }));
  posts.add(wires); return posts;
}
