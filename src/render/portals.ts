// Where a mapped road runs through the foot of the car park, the wall gets an opening for it, with a frame and a height bar.
import { Mesh, MeshStandardMaterial } from 'three';
import { midline, type Road } from './roads.ts';
import { patch } from './shared.ts';
import { Builder, type RGB } from './solids.ts';

type P2 = readonly [number, number];
export interface Portal { x: number; z: number; turn: number; wide: number }
const HIGH = 5.4, FRAME: RGB = [0.56, 0.54, 0.5], DARK: RGB = [0.02, 0.021, 0.022], BAR: RGB = [0.75, 0.52, 0.05];

/** Openings where roads on the ground cross the outline; crossings that would overlap share one. */
export function portals(roads: readonly Road[], outline: readonly P2[]): Portal[] {
  const out: Portal[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / long, uz = (b[1] - a[1]) / long, spans: [number, number][] = [];
    for (const r of roads) {
      const pts = midline(r, 6);
      for (let k = 1; k < pts.length; k++) {
        const [x, z, up] = pts[k - 1]!, [x2, z2, up2] = pts[k]!, side = (px: number, pz: number) => (px - a[0]) * -uz + (pz - a[1]) * ux, s = side(x, z), s2 = side(x2, z2); if (s * s2 > 0 || s === s2 || Math.max(up, up2) > 1) continue;
        const t = s / (s - s2), at = (x + (x2 - x) * t - a[0]) * ux + (z + (z2 - z) * t - a[1]) * uz, slant = Math.abs(s2 - s) / Math.hypot(x2 - x, z2 - z); if (slant < 0.35) continue; // it only grazes the wall
        const half = ((r.one ? r.n : r.n * 2) * 3.6 + 2.4) / 2 / slant; if (at - half > 1 && at + half < long - 1) spans.push([at - half, at + half]);
      }
    }
    spans.sort((p, q) => p[0] - q[0]);
    const joined = spans.reduce<[number, number][]>((all, s) => { const last = all.at(-1); return last && s[0] < last[1] + 1.2 ? [...all.slice(0, -1), [last[0], Math.max(last[1], s[1])]] : [...all, s]; }, []);
    for (const [from, to] of joined) { const m = (from + to) / 2; out.push({ x: a[0] + ux * m, z: a[1] + uz * m, turn: Math.atan2(uz, ux), wide: to - from }); }
  });
  return out;
}
export function portalMesh(list: readonly Portal[]): Mesh {
  const b = new Builder();
  for (const p of list) {
    const c = Math.cos(p.turn), s = Math.sin(p.turn), put = (u: number, y: number, long: number, high: number, deep: number, colour: RGB) => b.box(p.x + c * u, y, p.z + s * u, long, high, deep, colour, p.turn);
    put(0, 0, p.wide, HIGH, 0.5, DARK); put(0, HIGH, p.wide + 1.6, 0.8, 1.5, FRAME); for (const e of [-1, 1]) put(e * (p.wide / 2 + 0.4), 0, 0.8, HIGH, 1.5, FRAME);
    const posts = Math.floor(p.wide / 13); for (let k = 1; k <= posts; k++) put(-p.wide / 2 + (p.wide * k) / (posts + 1), 0, 0.7, HIGH, 1.2, FRAME);
    put(0, HIGH - 0.75, p.wide - 0.4, 0.22, 1.3, BAR);
  }
  const mesh = new Mesh(b.build(), patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { key: 'portals', emissive: 'if (diffuseColor.r < .025) totalEmissiveRadiance += vec3(1., .86, .62) * (.02 + .2 * uDark) * (.75 + .25 * stripe(vWorld.y, 1.35, 0., .5));' })); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
